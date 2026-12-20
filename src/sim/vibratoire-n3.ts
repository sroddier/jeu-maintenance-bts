/**
 * Surveillance vibratoire REM-M3 au niveau 3.
 * O-VIB débloque la ronde hebdomadaire. La courbe pilote l'état du motoréducteur :
 * pas de casse brutale sous 7,1 mm/s, forte probabilité au-delà.
 */
import { graineDepuisTexte, suivant } from "./prng";
import { usine } from "./usine";

export const VIB_V0_MIN = 2.8;
export const VIB_V0_MAX = 3.4;
export const VIB_PENTE_MIN = 0.35;
export const VIB_PENTE_MAX = 0.5;
export const SEUIL_ALERTE_MM_S = 4.5;
export const SEUIL_CRITIQUE_MM_S = 7.1;
export const RONDE_VIB_H = 0.5;
export const INTERVENTION_REM_M3_H_HOMME = 22;
export const INTERVENTION_REM_M3_H_CALENDAIRE = 22 / 3;
export const CASSE_REM_M3_H = 54;
export const CASSE_REM_M3_EUR = 54 * 1_200;
export const PROBA_CASSE_AU_DELA_CRITIQUE = 0.9;
export const TAUX_SAMEDI_EUR_H = usine.couts.taux_main_oeuvre_heures_sup_eur_par_h;
export const TAUX_DIMANCHE_EUR_H = usine.couts.taux_main_oeuvre_dimanche_eur_par_h;
export const COUT_MO_SAMEDI_REM_M3 = INTERVENTION_REM_M3_H_HOMME * TAUX_SAMEDI_EUR_H;

export interface ModeleVibratoire {
  v0: number;
  pente: number;
}

export interface PointCourbeVib {
  semaine: number;
  valeur: number | null;
  oubliee: boolean;
}

export interface EtatVibratoire {
  modele: ModeleVibratoire;
  /** Semaine d'origine de la tendance (1 au départ, puis semaine du remplacement). */
  origine: number;
  courbe: PointCourbeVib[];
  rondeFaiteCetteSemaine: boolean;
  interventionFaite: boolean;
  casse: boolean;
}

export type OptionE02RemM3 = "samedi_dimanche" | "sous_traitance";

export interface CoutInterventionRemM3 {
  heuresHomme: number;
  heuresCalendaire: number;
  heuresSamedi: number;
  heuresDimanche: number;
  coutMoEur: number;
  horsEnveloppe: true;
  arretProductionH: 0;
  option: "samedi" | OptionE02RemM3;
}

export function tirerModeleVibratoire(seedLabel: string): ModeleVibratoire {
  let rng = graineDepuisTexte(`${seedLabel}:n3-vib`);
  const a = suivant(rng);
  rng = a.state;
  const b = suivant(rng);
  return {
    v0: round2(VIB_V0_MIN + a.value * (VIB_V0_MAX - VIB_V0_MIN)),
    pente: round2(VIB_PENTE_MIN + b.value * (VIB_PENTE_MAX - VIB_PENTE_MIN)),
  };
}

export function etatVibratoireInitial(seedLabel: string): EtatVibratoire {
  return {
    modele: tirerModeleVibratoire(seedLabel),
    origine: 1,
    courbe: [],
    rondeFaiteCetteSemaine: false,
    interventionFaite: false,
    casse: false,
  };
}

/** v(semaine) = v0 + p × (semaine − origine). Semaine 1 = v0. */
export function vitesseSemaine(modele: ModeleVibratoire, semaine: number, origine = 1): number {
  const dt = Math.max(0, semaine - origine);
  return round2(modele.v0 + modele.pente * dt);
}

export function penteTendance(vDebut: number, vFin: number, semaines: number): number {
  if (semaines <= 0) throw new Error("Δt doit être strictement positif");
  return (vFin - vDebut) / semaines;
}

export function semainesAvantSeuil(v: number, pente: number, seuil: number): number {
  if (pente <= 0) throw new Error("La pente doit être strictement positive");
  return (seuil - v) / pente;
}

export function niveauVibratoire(v: number): "normal" | "alerte" | "critique" {
  if (v + 1e-9 >= SEUIL_CRITIQUE_MM_S) return "critique";
  if (v + 1e-9 >= SEUIL_ALERTE_MM_S) return "alerte";
  return "normal";
}

export function enregistrerRonde(etat: EtatVibratoire, semaine: number): EtatVibratoire {
  const suivantEtat = structuredClone(etat);
  const valeur = vitesseSemaine(suivantEtat.modele, semaine, suivantEtat.origine);
  suivantEtat.courbe = suivantEtat.courbe.filter((point) => point.semaine !== semaine);
  suivantEtat.courbe.push({ semaine, valeur, oubliee: false });
  suivantEtat.courbe.sort((a, b) => a.semaine - b.semaine);
  suivantEtat.rondeFaiteCetteSemaine = true;
  return suivantEtat;
}

export function oublierRonde(etat: EtatVibratoire, semaine: number): EtatVibratoire {
  const suivantEtat = structuredClone(etat);
  suivantEtat.courbe = suivantEtat.courbe.filter((point) => point.semaine !== semaine);
  suivantEtat.courbe.push({ semaine, valeur: null, oubliee: true });
  suivantEtat.courbe.sort((a, b) => a.semaine - b.semaine);
  suivantEtat.rondeFaiteCetteSemaine = false;
  return suivantEtat;
}

export function reinitialiserApresRemplacement(etat: EtatVibratoire, semaine: number, seedLabel: string): EtatVibratoire {
  const suivantEtat = structuredClone(etat);
  const modele = tirerModeleVibratoire(`${seedLabel}:apres-${semaine}`);
  suivantEtat.modele = { v0: Math.min(modele.v0, 2.9), pente: modele.pente };
  suivantEtat.origine = semaine;
  suivantEtat.interventionFaite = true;
  suivantEtat.casse = false;
  return suivantEtat;
}

export function cassePossible(v: number): boolean {
  return v + 1e-9 >= SEUIL_CRITIQUE_MM_S;
}

export function tirerCasseCatastrophique(rng: number, v: number): { state: number; casse: boolean } {
  if (!cassePossible(v)) return { state: rng, casse: false };
  const tirage = suivant(rng);
  return { state: tirage.state, casse: tirage.value < PROBA_CASSE_AU_DELA_CRITIQUE };
}

/**
 * 22 h·homme, 0 h d'arrêt production.
 * Sans malade : samedi, 50 €/h → 1 100 €.
 * E02 : samedi + dimanche (80 €/h) ou sous-traitance.
 */
export function coutInterventionProgrammeeRemM3(malade: boolean, option: OptionE02RemM3 | "samedi" = "samedi"): CoutInterventionRemM3 {
  if (!malade) {
    return {
      heuresHomme: INTERVENTION_REM_M3_H_HOMME,
      heuresCalendaire: round2(INTERVENTION_REM_M3_H_CALENDAIRE),
      heuresSamedi: INTERVENTION_REM_M3_H_HOMME,
      heuresDimanche: 0,
      coutMoEur: COUT_MO_SAMEDI_REM_M3,
      horsEnveloppe: true,
      arretProductionH: 0,
      option: "samedi",
    };
  }
  if (option === "sous_traitance") {
    const heures = INTERVENTION_REM_M3_H_HOMME;
    const cout = round2(heures * usine.couts.sous_traitance_eur_par_h + usine.couts.sous_traitance_deplacement_eur);
    return {
      heuresHomme: heures,
      heuresCalendaire: heures,
      heuresSamedi: 0,
      heuresDimanche: 0,
      coutMoEur: cout,
      horsEnveloppe: true,
      arretProductionH: 0,
      option: "sous_traitance",
    };
  }
  // 2 techniciens : samedi 8 h × 2 = 16 h, dimanche 3 h × 2 = 6 h.
  const heuresSamedi = 16;
  const heuresDimanche = 6;
  const cout = round2(heuresSamedi * TAUX_SAMEDI_EUR_H + heuresDimanche * TAUX_DIMANCHE_EUR_H);
  return {
    heuresHomme: INTERVENTION_REM_M3_H_HOMME,
    heuresCalendaire: 11,
    heuresSamedi,
    heuresDimanche,
    coutMoEur: cout,
    horsEnveloppe: true,
    arretProductionH: 0,
    option: "samedi_dimanche",
  };
}

export function outilsInterventionRemM3(): readonly string[] {
  return ["O-PALAN", "O-DYN"];
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}
