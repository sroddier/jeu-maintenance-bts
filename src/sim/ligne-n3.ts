/**
 * Accumulations de ligne du niveau 3 (NF E60-182).
 * 10 min absorbées par panne hors remplisseuse. L'Ao machine reste celui des TA propres.
 * Le niveau 2 conserve `photoLigne` sans accumulation.
 */
import { indicateursEquipement, estArretCompte } from "./indicateurs";
import { cadenceLigne, idGoulot } from "./niveau2-regles";
import { ORDRE_LIGNE, type EvenementPhoto, type PhotoLigne } from "./ligne-n2";
import { NIVEAU_3 } from "./niveau3-regles";
import { usine } from "./usine";

export const ABSORPTION_H = NIVEAU_3.absorptionMinutes / 60;

export interface DetailArretN3 {
  idEquipement: string;
  taH: number;
  absorbeH: number;
  repercuteH: number;
}

export interface PhotoLigneN3 extends PhotoLigne {
  sommeTaRem: number;
  sommeTaRepercuteHorsRem: number;
  sommeTaAbsorbe: number;
  details: DetailArretN3[];
}

/** Hors REM : TA_rep = max(0, TA − 10/60). Sur REM (goulot) : TA intégral. */
export function taRepercute(idEquipement: string, taH: number): number {
  if (taH <= 0) return 0;
  if (idEquipement === "REM") return taH;
  return Math.max(0, taH - ABSORPTION_H);
}

export function taAbsorbe(idEquipement: string, taH: number): number {
  if (taH <= 0) return 0;
  return Math.max(0, taH - taRepercute(idEquipement, taH));
}

export function photoLigneN3(evenements: readonly EvenementPhoto[], tr: number): PhotoLigneN3 {
  if (tr <= 0) throw new Error("Tr doit être strictement positif");
  const parMachine: PhotoLigne["parMachine"] = {};
  let sommeTA = 0;
  let produit = 1;
  for (const id of ORDRE_LIGNE) {
    const ind = indicateursEquipement(evenements, id, tr);
    parMachine[id] = ind;
    sommeTA += ind.sommeTA;
    produit *= ind.Ao / 100;
  }

  const details: DetailArretN3[] = [];
  let sommeTaRem = 0;
  let sommeTaRepercuteHorsRem = 0;
  let sommeTaAbsorbe = 0;
  for (const ev of evenements) {
    if (!estArretCompte(ev)) continue;
    if (!(ORDRE_LIGNE as readonly string[]).includes(ev.id_equipement)) continue;
    const taH = ev.duree_arret_totale_h;
    const repercuteH = taRepercute(ev.id_equipement, taH);
    const absorbeH = taAbsorbe(ev.id_equipement, taH);
    details.push({ idEquipement: ev.id_equipement, taH, absorbeH, repercuteH });
    sommeTaAbsorbe += absorbeH;
    if (ev.id_equipement === "REM") sommeTaRem += repercuteH;
    else sommeTaRepercuteHorsRem += repercuteH;
  }

  const coupures = evenements.filter((ev) => ev.type_maintenance === "arret_induit_externe" && !ev.hors_temps_ouverture);
  const heuresCoupure = coupures.reduce((somme, ev) => somme + ev.duree_arret_totale_h, 0);
  const heuresArretPropres = sommeTaRem + sommeTaRepercuteHorsRem;
  const tf = Math.max(0, tr - heuresArretPropres - heuresCoupure);
  const cadence = cadenceLigne();
  const produites = cadence * tf;
  const rebuts = evenements.reduce((somme, ev) => somme + ev.nb_rebuts_bouteilles, 0);
  const bonnes = Math.max(0, produites - rebuts);
  const aLigne = ((tr - heuresArretPropres) / tr) * 100;
  const dispo = (tf / tr) * 100;
  const tp = tf > 0 ? 100 : 0;
  const tq = produites > 0 ? (bonnes / produites) * 100 : 100;
  const trs = (bonnes / cadence / tr) * 100;
  const taux = usine.couts.penalite_arret_goulot_eur_par_h;
  const coutArret = round2((heuresArretPropres + heuresCoupure) * taux);
  const rebutsEur = evenements.reduce((somme, ev) => somme + ev.cout_rebuts_eur, 0);

  return {
    tr,
    parMachine,
    sommeTA,
    heuresCoupure,
    heuresArretLigne: heuresArretPropres + heuresCoupure,
    aLigne,
    produitAo: produit * 100,
    tf,
    cadence,
    produites,
    rebuts,
    bonnes,
    do: dispo,
    tp,
    tq,
    trs,
    moyenneTaux: (dispo + tp + tq) / 3,
    coutArret,
    rebutsEur,
    sommeTaRem,
    sommeTaRepercuteHorsRem,
    sommeTaAbsorbe,
    details,
  };
}

export function aoGoulotN3(photo: PhotoLigneN3): number {
  return photo.parMachine[idGoulot()]?.Ao ?? 0;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}
