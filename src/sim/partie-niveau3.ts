/**
 * Orchestration d'une partie de niveau 3.
 * API pure pour l'UI : Planifier → Événements → Consignation → Intervenir → Bilan.
 * Branche le stock / PC / possession / rupture / accumulations de la PR 1
 * et la consignation, la vibratoire, F9–F11 et le barème de cette PR.
 */
import { graineConsommation, tirerConsommation, type PieceTiree } from "./consommation";
import { calculerCout, type DetailCout, type PieceFacturee } from "./couts";
import {
  choisirTypeConsignation,
  etatConsignationInitial,
  interventionAutorisee,
  malusSecurite,
  ouvrirConsignation,
  poserEtapeConsignation,
  tenterInterventionSansConsignation,
  type EtatConsignation,
  type IdEtapeConsignation,
  type TypeConsignation,
} from "./consignation-n3";
import {
  diagnosticActif,
  etatDiagnosticInitial,
  ficheDiagnostic,
  supplementDiagnostic,
  type EtatDiagnostic,
  type FamilleDiagnostic,
} from "./diagnostic-n2";
import { tirageDureesCuratives, tirageRenouvellement, tirageReparationMinimale } from "./fiabilite";
import { formatEuros } from "./format";
import {
  creditTentative,
  exerciceAtelierN3,
  formationN3DuTour,
  preuvePcN3,
  preuvePossessionN3,
  preuveVibratoireN3,
  questionsBilanN3,
  type IdFormationN3,
  type PreuveN3,
  type QuestionLectureN3,
} from "./formations-n3";
import { aoGoulotN3, photoLigneN3, type PhotoLigneN3 } from "./ligne-n3";
import { rebutsCuratif } from "./niveau1";
import {
  NIVEAU_3,
  TECHNICIENS_N3,
  acheterOutilVibratoire,
  budgetInitialN3,
  coutGlobalN3,
  evenementSpecialN3,
  imputerBonN3,
  preparerBonN3,
  type BudgetN3,
} from "./niveau3-regles";
import {
  delaiExpressHeures,
  delaiStandardHeuresPiece,
  demandesPourPlafond,
  epiComplet,
  horsSpecialite,
  idGoulot,
  reparationMajoree,
  type DemandeDepassement,
  type LigneAchat,
} from "./niveau2-regles";
import { graineDepuisTexte, suivant } from "./prng";
import { parserNombre } from "./saisie";
import {
  PIECES_CRITIQUES_N3,
  alertePointCommande,
  coutPossessionSemaineN3,
  estPieceCritiqueN3,
  evaluerRuptureCritique,
  pcCorrige,
  quantiteIntervention,
  quantiteStockN3,
  stockInitialN3,
  type CauseRupture,
  type LotStockN3,
  type VerdictRuptureN3,
} from "./stock-n3";
import type { ModeDefaillance } from "./types";
import {
  depannageAutorise,
  heuresParSemaine,
  modeQuelconque,
  pieceParRef,
  politiqueRemM1,
  regleDepannage,
  usine,
} from "./usine";
import {
  ACTIONS_PREVENTIVES,
  actionParId,
  coutMainOeuvreSamedi,
  technicienPreventif,
} from "./variete-n2";
import { tacheN3DuTour } from "./variete-n3";
import {
  CASSE_REM_M3_EUR,
  CASSE_REM_M3_H,
  RONDE_VIB_H,
  coutInterventionProgrammeeRemM3,
  enregistrerRonde,
  etatVibratoireInitial,
  oublierRonde,
  reinitialiserApresRemplacement,
  tirerCasseCatastrophique,
  vitesseSemaine,
  type EtatVibratoire,
  type OptionE02RemM3,
} from "./vibratoire-n3";
import {
  COUT_REFERENCE_N3,
  calculerScoreNiveau3,
  mediane,
  type ScoreNiveau3,
} from "./bareme-n3";

const EPS = 1e-6;

export type PhaseN3 =
  | "goulot"
  | "planifier"
  | "evenements"
  | "consignation"
  | "intervenir"
  | "arbitrage"
  | "bilan"
  | "termine";

export interface CommandeN3 {
  id: string;
  ref: string;
  qte: number;
  delai: "standard" | "express";
  prixUnitaire: number;
  heureCommande: number;
  heureArrivee: number;
  livree: boolean;
  retard: boolean;
  fausse: boolean;
}

export interface EvenementN3 {
  id_evenement: string;
  id_equipement: string;
  id_sous_ensemble: string;
  id_mode_defaillance: string;
  description: string;
  type_maintenance: string;
  action: string;
  reparation_provisoire: boolean;
  hors_temps_ouverture: boolean;
  debut_arret_h_ouverture: number | null;
  duree_detection_h: number;
  duree_attente_logistique_h: number;
  duree_reparation_active_h: number;
  duree_remise_en_service_h: number;
  duree_arret_totale_h: number;
  nb_techniciens: number;
  intervenant: "interne" | "sous_traitance";
  cout_pieces_eur: number;
  cout_main_oeuvre_eur: number;
  cout_sous_traitance_eur: number;
  cout_direct_eur: number;
  cout_indirect_eur: number;
  cout_total_eur: number;
  cout_arret_production_eur: number;
  nb_rebuts_bouteilles: number;
  cout_rebuts_eur: number;
  tour: number;
  rechute: boolean;
}

export interface PanneN3 {
  modeId: string;
  eqId: string;
  heure: number;
  detection: number;
  reparation: number;
  remise: number;
  rechute: boolean;
  pieces: PieceTiree[];
  diagnostic: EtatDiagnostic | null;
  causeFournisseur: CauseRupture;
}

export interface ChoixN3 {
  nature: "palliatif" | "curatif";
  intervenant: "interne" | "sous_traitance";
  approvisionnement: "stock" | "express" | "standard";
  techniciens: string[];
  epi: string[];
  demandes: DemandeDepassement[];
}

export interface BilanN3 {
  tour: number;
  tr: number;
  photo: PhotoLigneN3;
  preuve: PreuveN3 | null;
  questions: QuestionLectureN3[];
  atelier: { saisies: Record<string, number | null>; resolu: boolean; credit: number } | null;
}

export type DecisionN3 =
  | { type: "goulot"; equipement: string }
  | {
      type: "planning";
      commandes: LigneAchat[];
      demandes: DemandeDepassement[];
      preventif?: string | null;
      acheterOVib?: boolean;
      rondeVibratoire?: boolean;
      interventionRemM3?: "samedi" | OptionE02RemM3 | "attendre" | null;
      pcParRef?: Record<string, number>;
    }
  | { type: "lire" }
  | { type: "consignation-type"; consignation: TypeConsignation }
  | { type: "consignation-etape"; etape: IdEtapeConsignation }
  | { type: "diagnostic"; famille?: FamilleDiagnostic; mode?: string }
  | { type: "intervention"; choix: ChoixN3 }
  | { type: "arbitrage-rupture"; choix: "express" | "attendre" }
  | { type: "saisie"; preuve?: string; questions?: Record<string, string>; atelier?: Record<string, string> }
  | { type: "formation"; id: IdFormationN3; issue: "faite" | "reportee" }
  | { type: "tour-suivant" };

export interface PartieN3 {
  version: 1;
  niveau: 3;
  seedLabel: string;
  seed: number;
  pseudo: string;
  rng: number;
  rngPieces: number;
  rngEvenements: number;
  rngRetard: number;
  rngCasse: number;
  tour: number;
  phase: PhaseN3;
  suite: "intervenir" | "bilan" | "consignation" | null;
  heure: number;
  semaineDebut: number;
  cloturee: boolean;
  age: Record<string, number>;
  prochainAge: Record<string, number>;
  suspendus: string[];
  indisponibleJusqua: number | null;
  stock: LotStockN3[];
  commandes: CommandeN3[];
  evenements: EvenementN3[];
  recit: { tour: number; heure: number | null; texte: string }[];
  panne: PanneN3 | null;
  bilan: BilanN3 | null;
  bilansClos: BilanN3[];
  budget: BudgetN3;
  pcParRef: Record<string, number>;
  tourAlerte: Record<string, number>;
  commandeDesAlerte: Record<string, boolean>;
  surveillanceOVib: boolean;
  vibratoire: EtatVibratoire;
  consignation: EtatConsignation;
  goulotChoisi: string | null;
  goulotJuste: boolean;
  maladeId: string | null;
  evenementsSemaineTires: boolean;
  coupureAPoser: boolean;
  e01Compte: number;
  e03Vu: boolean;
  e04Vu: boolean;
  e08Tour: number | null;
  e08Fait: boolean;
  preventifChoisi: string | null;
  interventionRemM3Semaine: "samedi" | OptionE02RemM3 | "attendre" | null;
  rondeDemandee: boolean;
  formationsFaites: IdFormationN3[];
  preuvesFaites: Array<PreuveN3["id"]>;
  creditsPreuves: number[];
  creditsLectures: number[];
  creditAtelier: number;
  ruptureNonExcusee: boolean;
  rupturesExcusees: number;
  dernierVerdict: VerdictRuptureN3 | null;
  arbitrageRupture: boolean;
  compteurEvenement: number;
  compteurCommande: number;
  heuresMoHorsEnveloppe: number;
  coutMoHorsEnveloppe: number;
  journal: DecisionN3[];
  erreur: string | null;
  badgePilote: boolean;
}

export function demarrerNiveau3(seedLabel: string, pseudo: string): PartieN3 {
  const seed = graineDepuisTexte(seedLabel);
  let rng = seed;
  const age: Record<string, number> = {};
  const prochainAge: Record<string, number> = {};
  for (const { mode } of tousLesModes()) {
    age[mode.id_mode] = 0;
    if (mode.id_mode === "REM-M3") {
      prochainAge[mode.id_mode] = Number.POSITIVE_INFINITY;
      continue;
    }
    const tirage =
      mode.effet_correctif === "reparation_minimale" ? tirageReparationMinimale(rng, mode, 0) : tirageRenouvellement(rng, mode);
    rng = tirage.state;
    prochainAge[mode.id_mode] = tirage.age;
  }
  const e08 = suivant(graineDepuisTexte(`${seed}:n3-e08`));
  return {
    version: 1,
    niveau: 3,
    seedLabel: seedLabel.trim(),
    seed,
    pseudo: pseudo.trim(),
    rng,
    rngPieces: graineConsommation(seed),
    rngEvenements: graineDepuisTexte(`${seed}:n3-evenements`),
    rngRetard: graineDepuisTexte(`${seed}:n3-retards`),
    rngCasse: graineDepuisTexte(`${seed}:n3-casse`),
    tour: 1,
    phase: "goulot",
    suite: null,
    heure: 0,
    semaineDebut: 0,
    cloturee: false,
    age,
    prochainAge,
    suspendus: [],
    indisponibleJusqua: null,
    stock: stockInitialN3(),
    commandes: [],
    evenements: [],
    recit: [
      {
        tour: 1,
        heure: 0,
        texte: tacheN3DuTour(1)?.enonce ?? "Semaine 1 : zéro rupture sur les critiques.",
      },
    ],
    panne: null,
    bilan: null,
    bilansClos: [],
    budget: budgetInitialN3(),
    pcParRef: {},
    tourAlerte: {},
    commandeDesAlerte: {},
    surveillanceOVib: false,
    vibratoire: etatVibratoireInitial(seedLabel),
    consignation: etatConsignationInitial(),
    goulotChoisi: null,
    goulotJuste: false,
    maladeId: null,
    evenementsSemaineTires: false,
    coupureAPoser: false,
    e01Compte: 0,
    e03Vu: false,
    e04Vu: false,
    e08Tour: 1 + Math.floor(e08.value * 8),
    e08Fait: false,
    preventifChoisi: null,
    interventionRemM3Semaine: null,
    rondeDemandee: false,
    formationsFaites: [],
    preuvesFaites: [],
    creditsPreuves: [],
    creditsLectures: [],
    creditAtelier: 0,
    ruptureNonExcusee: false,
    rupturesExcusees: 0,
    dernierVerdict: null,
    arbitrageRupture: false,
    compteurEvenement: 0,
    compteurCommande: 0,
    heuresMoHorsEnveloppe: 0,
    coutMoHorsEnveloppe: 0,
    journal: [],
    erreur: null,
    badgePilote: false,
  };
}

export function appliquerNiveau3(partie: PartieN3, decision: DecisionN3, journaliser = true): PartieN3 {
  const p = structuredClone(partie);
  p.erreur = null;
  switch (decision.type) {
    case "goulot":
      return appliquerGoulot(p, decision, journaliser);
    case "planning":
      return appliquerPlanning(p, decision, journaliser);
    case "lire":
      return appliquerLire(p, decision, journaliser);
    case "consignation-type":
      return appliquerConsignationType(p, decision, journaliser);
    case "consignation-etape":
      return appliquerConsignationEtape(p, decision, journaliser);
    case "diagnostic":
      return appliquerDiagnostic(p, decision, journaliser);
    case "intervention":
      return appliquerIntervention(p, decision, journaliser);
    case "arbitrage-rupture":
      return appliquerArbitrageRupture(p, decision, journaliser);
    case "saisie":
      return appliquerSaisie(p, decision, journaliser);
    case "formation":
      return appliquerFormation(p, decision, journaliser);
    case "tour-suivant":
      return appliquerTourSuivant(p, decision, journaliser);
    default:
      p.erreur = "Décision inconnue.";
      return p;
  }
}

export function jouerNiveau3(seedLabel: string, politique: (p: PartieN3) => DecisionN3, maxEtapes = 1200): PartieN3 {
  let p = demarrerNiveau3(seedLabel, "simulation");
  let etapes = 0;
  while (p.phase !== "termine") {
    if (++etapes > maxEtapes) throw new Error(`Partie niveau 3 bloquée en phase ${p.phase}, tour ${p.tour}`);
    p = appliquerNiveau3(p, politique(p));
    if (p.erreur) throw new Error(`${p.erreur} (phase ${p.phase}, tour ${p.tour})`);
  }
  return p;
}

export function rejouerNiveau3(seedLabel: string, pseudo: string, journal: readonly DecisionN3[]): PartieN3 {
  let p = demarrerNiveau3(seedLabel, pseudo);
  for (const decision of journal) p = appliquerNiveau3(p, decision, false);
  return p;
}

export function quantiteEnCommandeN3(p: PartieN3, ref: string): number {
  return p.commandes.filter((c) => c.ref === ref && !c.livree).reduce((s, c) => s + c.qte, 0);
}

export function coutGlobalPartieN3(p: PartieN3): number {
  const interventions = p.evenements.reduce((somme, ev) => somme + ev.cout_total_eur, 0);
  return coutGlobalN3(p.budget, interventions);
}

export function photoPartieN3(p: PartieN3, tr = p.tour * heuresParSemaine()): PhotoLigneN3 {
  return photoLigneN3(p.evenements, tr);
}

export function evaluerNiveau3(p: PartieN3): {
  photo: PhotoLigneN3;
  coutGlobal: number;
  coutReference: number;
  score: ScoreNiveau3;
} {
  const photo = photoPartieN3(p, NIVEAU_3.nbTours * heuresParSemaine());
  const coutGlobal = coutGlobalPartieN3(p);
  const coutReference = COUT_REFERENCE_N3 > 0 ? COUT_REFERENCE_N3 : coutGlobal;
  const score = calculerScoreNiveau3({
    aoGoulotPct: aoGoulotN3(photo),
    trsPct: photo.trs,
    coutGlobal,
    coutReference,
    creditPreuves: moyenneCreditsPreuves(p),
    creditLectures: moyenne(p.creditsLectures),
    creditPc: creditReglagePc(p),
    creditAtelier: p.creditAtelier,
    malusSecurite: malusSecurite(p.consignation),
    ruptureNonExcusee: p.ruptureNonExcusee,
  });
  return { photo, coutGlobal, coutReference, score };
}

export function politiqueReferenceN3(p: PartieN3): DecisionN3 {
  if (p.phase === "goulot") return { type: "goulot", equipement: idGoulot() };
  if (p.phase === "planifier") {
    const pcParRef = Object.fromEntries(PIECES_CRITIQUES_N3.map((ref) => [ref, pcCorrige(ref)]));
    const commandes = besoinsReference(p);
    const v = vitesseSemaine(p.vibratoire.modele, p.tour, p.vibratoire.origine);
    const peutIntervenir =
      p.tour >= 7 &&
      !p.vibratoire.interventionFaite &&
      quantiteStockN3(p.stock, "P-REM-04") >= 1 &&
      v + 1e-9 >= 4.5;
    let interventionRemM3: "samedi" | OptionE02RemM3 | "attendre" | null = null;
    if (p.tour >= 7 && !p.vibratoire.interventionFaite) {
      if (peutIntervenir) interventionRemM3 = p.maladeId ? "samedi_dimanche" : "samedi";
      else interventionRemM3 = "attendre";
    }
    return {
      type: "planning",
      commandes,
      demandes: demandesPourPlafond(p.budget.cumulPiecesEur, commandes),
      preventif: p.tour >= 4 ? "aucune" : null,
      acheterOVib: p.tour === 1 && !p.budget.oVibAchete,
      rondeVibratoire: p.budget.oVibAchete || p.tour === 1,
      interventionRemM3,
      pcParRef,
    };
  }
  if (p.phase === "evenements") return { type: "lire" };
  if (p.phase === "consignation" && p.panne) {
    const session = p.consignation.session;
    if (!session?.typeChoisi || session.typeChoisi !== session.typeRequis) {
      const mode = modeQuelconque(p.panne.modeId);
      const type = mode.consignation === "electrique" ? "electrique" : "les_deux";
      return { type: "consignation-type", consignation: type };
    }
    const prochaine = (["separation", "condamnation", "identification_dissipation", "vat_verification"] as const)[
      session.etapesFaites.length
    ];
    return { type: "consignation-etape", etape: prochaine ?? "vat_verification" };
  }
  if (p.phase === "intervenir" && p.panne) {
    if (p.panne.diagnostic && p.panne.diagnostic.etape !== "resolu") {
      const fiche = ficheDiagnostic(p.panne.modeId);
      if (p.panne.diagnostic.etape === "famille") return { type: "diagnostic", famille: fiche.famille };
      return { type: "diagnostic", mode: fiche.modeId };
    }
    return { type: "intervention", choix: choixReference(p) };
  }
  if (p.phase === "arbitrage") return { type: "arbitrage-rupture", choix: "express" };
  if (p.phase === "bilan" && p.bilan && bilanIncomplet(p.bilan)) {
    const questions: Record<string, string> = {};
    for (const q of p.bilan.questions) if (!q.resolu) questions[q.id] = q.reponse;
    const atelier: Record<string, string> = {};
    if (p.bilan.atelier && !p.bilan.atelier.resolu) {
      for (const saisie of exerciceAtelierN3().saisies) atelier[saisie.id] = String(saisie.attendu);
    }
    return {
      type: "saisie",
      preuve: p.bilan.preuve && !p.bilan.preuve.resolu ? String(p.bilan.preuve.attendu) : undefined,
      questions,
      atelier: p.bilan.atelier ? atelier : undefined,
    };
  }
  return { type: "tour-suivant" };
}

export function calibrerCoutReferenceN3(nb = 200): { mediane: number; couts: number[] } {
  const couts: number[] = [];
  for (let i = 1; i <= nb; i += 1) {
    const partie = jouerNiveau3(String(i), politiqueReferenceN3);
    couts.push(coutGlobalPartieN3(partie));
  }
  return { mediane: mediane(couts), couts };
}

function appliquerGoulot(p: PartieN3, decision: Extract<DecisionN3, { type: "goulot" }>, journaliser: boolean): PartieN3 {
  if (p.phase !== "goulot" || p.goulotChoisi) {
    p.erreur = "Le goulot a déjà été désigné.";
    return p;
  }
  if (!usine.equipements.some((eq) => eq.id_equipement === decision.equipement)) {
    p.erreur = "Équipement inconnu.";
    return p;
  }
  p.goulotChoisi = decision.equipement;
  p.goulotJuste = decision.equipement === idGoulot();
  p.phase = "planifier";
  if (journaliser) p.journal.push(structuredClone(decision));
  p.recit.push({
    tour: p.tour,
    heure: 0,
    texte: p.goulotJuste ? "Goulot désigné : la remplisseuse." : `Le goulot est ${idGoulot()}.`,
  });
  return p;
}

function appliquerPlanning(p: PartieN3, decision: Extract<DecisionN3, { type: "planning" }>, journaliser: boolean): PartieN3 {
  if (p.phase !== "planifier") {
    p.erreur = "Le planning est déjà validé.";
    return p;
  }
  if (p.tour === 1 && !p.budget.oVibAchete && !decision.acheterOVib) {
    p.erreur = "L'analyseur O-VIB s'achète dès la semaine 1.";
    return p;
  }
  if (decision.acheterOVib) {
    const achat = acheterOutilVibratoire(p.budget, p.tour);
    if (!achat.ok) {
      p.erreur = achat.erreur ?? "Achat O-VIB refusé";
      return p;
    }
    p.budget = achat.budget;
    p.surveillanceOVib = true;
    p.recit.push({ tour: p.tour, heure: p.heure, texte: `O-VIB acheté : ${formatEuros(achat.prixEur)}, hors enveloppe, dans le coût global.` });
  }
  if (decision.pcParRef) {
    for (const [ref, pc] of Object.entries(decision.pcParRef)) {
      if (!Number.isInteger(pc) || pc < 0) {
        p.erreur = "Le point de commande doit être un entier positif ou nul";
        return p;
      }
      p.pcParRef[ref] = pc;
      noterAlerte(p, ref);
    }
  }
  if (p.tour >= 4) {
    const retenu = decision.preventif ?? null;
    if (retenu && retenu !== "aucune") {
      if (!actionParId(retenu)) {
        p.erreur = "Action préventive inconnue.";
        return p;
      }
      p.preventifChoisi = retenu;
    }
  }
  p.rondeDemandee = decision.rondeVibratoire === true;
  p.interventionRemM3Semaine = decision.interventionRemM3 ?? null;
  for (const ligne of decision.commandes) {
    if (ligne.qte === 0) continue;
    if (!Number.isInteger(ligne.qte) || ligne.qte < 0 || ligne.qte > 20) {
      p.erreur = "La quantité commandée est un entier de 0 à 20.";
      return p;
    }
    if (!usine.pieces.some((piece) => piece.ref === ligne.ref)) {
      p.erreur = `Référence inconnue : ${ligne.ref}.`;
      return p;
    }
  }
  const bon = preparerBonN3(p.budget.cumulPiecesEur, decision.commandes, decision.demandes);
  p.budget = imputerBonN3(p.budget, bon);
  for (const ligne of bon.lignes) {
    if (!ligne.acceptee) {
      p.recit.push({
        tour: p.tour,
        heure: p.heure,
        texte: `${ligne.ref} × ${ligne.qte} n'est pas commandé : plafond pièces ou demande de dépassement manquante.`,
      });
      continue;
    }
    poserCommande(p, ligne.ref, ligne.qte, ligne.delai, round4(ligne.prixPaye / ligne.qte));
    noterCommandeAlerte(p, ligne.ref);
  }
  if (journaliser) p.journal.push(structuredClone(decision));
  return simuler(p);
}

function appliquerLire(p: PartieN3, decision: DecisionN3, journaliser: boolean): PartieN3 {
  if (p.phase !== "evenements") {
    p.erreur = "Il n'y a pas d'événements à poursuivre.";
    return p;
  }
  if (journaliser) p.journal.push(structuredClone(decision));
  if (p.suite === "consignation" && p.panne) {
    p.phase = "consignation";
    return p;
  }
  if (p.suite === "intervenir" && p.panne) {
    p.phase = "intervenir";
    return p;
  }
  if (p.suite === "bilan") {
    p.bilan = creerBilan(p);
    p.phase = "bilan";
    return p;
  }
  p.erreur = "La semaine n'a pas de suite.";
  return p;
}

function appliquerConsignationType(
  p: PartieN3,
  decision: Extract<DecisionN3, { type: "consignation-type" }>,
  journaliser: boolean,
): PartieN3 {
  if (p.phase !== "consignation" || !p.panne) {
    p.erreur = "Aucune consignation en cours.";
    return p;
  }
  if (!p.consignation.session) p.consignation = ouvrirConsignation(p.consignation, modeQuelconque(p.panne.modeId));
  const resultat = choisirTypeConsignation(p.consignation, decision.consignation, p.tour);
  p.consignation = resultat.etat;
  p.recit.push({ tour: p.tour, heure: p.heure, texte: resultat.message });
  if (journaliser) p.journal.push(structuredClone(decision));
  return p;
}

function appliquerConsignationEtape(
  p: PartieN3,
  decision: Extract<DecisionN3, { type: "consignation-etape" }>,
  journaliser: boolean,
): PartieN3 {
  if (p.phase !== "consignation" || !p.panne) {
    p.erreur = "Aucune consignation en cours.";
    return p;
  }
  const resultat = poserEtapeConsignation(p.consignation, decision.etape, p.tour);
  p.consignation = resultat.etat;
  p.recit.push({ tour: p.tour, heure: p.heure, texte: resultat.message });
  if (journaliser) p.journal.push(structuredClone(decision));
  if (resultat.ok && interventionAutorisee(p.consignation)) p.phase = "intervenir";
  return p;
}

function appliquerDiagnostic(p: PartieN3, decision: Extract<DecisionN3, { type: "diagnostic" }>, journaliser: boolean): PartieN3 {
  if (p.phase !== "intervenir" || !p.panne?.diagnostic) {
    p.erreur = "Aucun diagnostic en cours.";
    return p;
  }
  const fiche = ficheDiagnostic(p.panne.modeId);
  const diag = p.panne.diagnostic;
  if (diag.etape === "famille") {
    if (decision.famille === fiche.famille) {
      diag.etape = "mode";
      diag.message = "Famille juste.";
    } else {
      diag.essaisFamille += 1;
      diag.erreur = true;
      diag.message = fiche.indiceFamille;
    }
  } else if (diag.etape === "mode") {
    if (decision.mode === fiche.modeId) {
      diag.etape = "resolu";
      diag.message = "Mode juste.";
    } else {
      diag.essaisMode += 1;
      diag.erreur = true;
      diag.message = fiche.indiceMode;
    }
  }
  if (journaliser) p.journal.push(structuredClone(decision));
  return p;
}

function appliquerIntervention(p: PartieN3, decision: Extract<DecisionN3, { type: "intervention" }>, journaliser: boolean): PartieN3 {
  if ((p.phase !== "intervenir" && p.phase !== "consignation") || !p.panne) {
    p.erreur = "Aucune intervention en cours.";
    return p;
  }
  if (!interventionAutorisee(p.consignation)) {
    const oubli = tenterInterventionSansConsignation(p.consignation, p.tour);
    p.consignation = oubli.etat;
    p.erreur = oubli.message;
    p.phase = "consignation";
    if (journaliser) p.journal.push(structuredClone(decision));
    return p;
  }
  if (p.panne.diagnostic && p.panne.diagnostic.etape !== "resolu") {
    p.erreur = "Termine le diagnostic avant d'intervenir.";
    return p;
  }
  const choix = decision.choix;
  const panne = p.panne;
  const mode = modeQuelconque(panne.modeId);
  const palliatif = choix.nature === "palliatif";
  if (palliatif && !depannageAutorise(mode)) {
    p.erreur = `Dépannage provisoire impossible pour ${mode.id_mode}.`;
    return p;
  }
  if (!epiComplet(mode, choix.epi)) {
    p.erreur = "EPI incomplets ou inadaptés à ce mode. L'intervention reste bloquée, sans malus.";
    return p;
  }
  if (choix.intervenant === "interne") {
    if (choix.techniciens.length === 0) {
      p.erreur = "Choisis au moins un technicien.";
      return p;
    }
    if (choix.techniciens.some((id) => id === p.maladeId)) {
      p.erreur = "Ce technicien est malade cette semaine.";
      return p;
    }
  }
  const piecesPanne = palliatif ? [] : panne.pieces;
  for (const piece of piecesPanne) {
    const stock = quantiteStockN3(p.stock, piece.ref);
    if (choix.approvisionnement === "stock" && stock < piece.quantite) {
      const verdict = evaluerBesoin(p, piece.ref, piece.quantite, causeRuptureN3(p, piece.ref, panne.causeFournisseur));
      p.dernierVerdict = verdict;
      if (verdict.rupture && verdict.excusee) {
        p.arbitrageRupture = true;
        p.phase = "arbitrage";
        p.rupturesExcusees += 1;
        p.recit.push({ tour: p.tour, heure: p.heure, texte: verdict.motif });
        if (journaliser) p.journal.push(structuredClone(decision));
        return p;
      }
      if (verdict.rupture && verdict.arretImmediat) {
        p.ruptureNonExcusee = true;
        p.phase = "termine";
        p.recit.push({ tour: p.tour, heure: p.heure, texte: verdict.motif });
        if (journaliser) p.journal.push(structuredClone(decision));
        return p;
      }
      if (verdict.rupture && !verdict.arretImmediat) {
        p.arbitrageRupture = true;
        p.phase = "arbitrage";
        p.recit.push({ tour: p.tour, heure: p.heure, texte: `${verdict.motif} Express ou attendre.` });
        if (journaliser) p.journal.push(structuredClone(decision));
        return p;
      }
      p.erreur = `Stock insuffisant pour ${piece.ref}.`;
      return p;
    }
  }
  return executerIntervention(p, choix, journaliser, decision);
}

function appliquerArbitrageRupture(
  p: PartieN3,
  decision: Extract<DecisionN3, { type: "arbitrage-rupture" }>,
  journaliser: boolean,
): PartieN3 {
  if (p.phase !== "arbitrage" || !p.panne) {
    p.erreur = "Aucun arbitrage de rupture.";
    return p;
  }
  p.arbitrageRupture = false;
  if (journaliser) p.journal.push(structuredClone(decision));
  if (decision.choix === "attendre") {
    p.recit.push({ tour: p.tour, heure: p.heure, texte: "Attente de la livraison. La ligne reste arrêtée." });
    const piece = p.panne.pieces[0];
    if (piece) {
      const commande = p.commandes.find((c) => c.ref === piece.ref && !c.livree);
      if (commande) {
        p.indisponibleJusqua = Math.max(p.indisponibleJusqua ?? 0, commande.heureArrivee);
      }
    }
    p.panne = null;
    p.consignation = { ...p.consignation, session: null };
    return simuler(p);
  }
  const choix = choixReference(p);
  choix.approvisionnement = "express";
  return executerIntervention(p, choix, false, { type: "intervention", choix });
}

function executerIntervention(p: PartieN3, choix: ChoixN3, journaliser: boolean, decision: DecisionN3): PartieN3 {
  const panne = p.panne;
  if (!panne) {
    p.erreur = "Aucune panne à traiter.";
    return p;
  }
  const mode = modeQuelconque(panne.modeId);
  const palliatif = choix.nature === "palliatif";
  const hors = choix.intervenant === "interne" && horsSpecialite(mode, choix.techniciens);
  const base = palliatif ? regleDepannage(mode).duree_reparation_active_h : panne.reparation;
  const reparation = reparationMajoree(base, hors, false, palliatif);
  const detection = panne.detection + supplementDiagnostic(panne.diagnostic);
  const piecesPanne = palliatif ? [] : panne.pieces;
  let attente = piecesPanne.length === 0 ? 0 : 0.25;
  let pieces: PieceFacturee[] = [];
  let depuisStock = false;
  if (piecesPanne.length > 0 && choix.approvisionnement === "stock") {
    depuisStock = true;
    pieces = piecesPanne.map((piece) => ({
      ref: piece.ref,
      quantite: piece.quantite,
      prixUnitaire: pieceParRef(piece.ref).prix_unitaire_eur,
    }));
  } else if (piecesPanne.length > 0) {
    const delaiAchat: "standard" | "express" = choix.approvisionnement === "express" ? "express" : "standard";
    const lignes = piecesPanne.map((piece) => ({ ref: piece.ref, qte: piece.quantite, delai: delaiAchat }));
    const bon = preparerBonN3(p.budget.cumulPiecesEur, lignes, choix.demandes);
    if (bon.lignes.some((ligne) => !ligne.acceptee)) {
      p.erreur = "La demande de dépassement n'est pas remplie : la pièce n'est pas commandée.";
      return p;
    }
    p.budget = imputerBonN3(p.budget, bon);
    attente = 0;
    for (const piece of piecesPanne) {
      const catalogue = pieceParRef(piece.ref);
      const retard = delaiAchat === "standard" && tirerE03(p);
      const delai = delaiAchat === "express" ? delaiExpressHeures(catalogue) : delaiStandardHeuresPiece(catalogue) + (retard ? 80 : 0);
      attente = Math.max(attente, delai);
      const unitaire =
        delaiAchat === "express"
          ? round4(catalogue.prix_unitaire_eur * (1 + usine.couts.majoration_express_pct / 100))
          : catalogue.prix_unitaire_eur;
      pieces.push({ ref: piece.ref, quantite: piece.quantite, prixUnitaire: unitaire });
    }
  }
  if (choix.intervenant === "sous_traitance") attente = Math.max(attente, usine.couts.sous_traitance_delai_arrivee_h);
  const chiffre = chiffrer(panne.eqId, panne, {
    detection,
    attente,
    reparation,
    remise: panne.remise,
    pieces,
    rebuts: palliatif ? 0 : rebutsCuratif(mode.id_mode),
    intervenant: choix.intervenant,
    nbTechniciens: choix.intervenant === "interne" ? choix.techniciens.length : 0,
  });
  pousserEvenement(p, {
    eqId: panne.eqId,
    mode,
    type: "corrective_immediate",
    action: palliatif ? "depannage" : piecesPanne.length === 0 ? "reglage" : "remplacement",
    provisoire: palliatif,
    hors: false,
    debut: panne.heure,
    detection: chiffre.detection,
    attente: chiffre.attente,
    reparation: chiffre.reparation,
    remise: chiffre.remise,
    intervenant: choix.intervenant,
    nbTechniciens: choix.intervenant === "interne" ? choix.techniciens.length : 0,
    pieces: chiffre.pieceArrivee ? pieces : [],
    rebuts: chiffre.reparationFaite ? (palliatif ? 0 : rebutsCuratif(mode.id_mode)) : 0,
    cout: chiffre.cout,
    rechute: panne.rechute,
  });
  if (depuisStock && chiffre.pieceArrivee) {
    for (const piece of piecesPanne) consommer(p, piece.ref, piece.quantite);
  }
  const horizon = NIVEAU_3.nbTours * heuresParSemaine();
  const finArret = panne.heure + chiffre.cout.ta;
  p.indisponibleJusqua = chiffre.tronque ? Math.max(finArret, horizon) : finArret;
  if (!palliatif && chiffre.reparationFaite) appliquerEffetCuratif(p, mode);
  p.panne = null;
  p.consignation = { ...p.consignation, session: null };
  if (journaliser) p.journal.push(structuredClone(decision));
  return simuler(p);
}

function appliquerSaisie(p: PartieN3, decision: Extract<DecisionN3, { type: "saisie" }>, journaliser: boolean): PartieN3 {
  if (p.phase !== "bilan" || !p.bilan) {
    p.erreur = "Le bilan n'est pas ouvert.";
    return p;
  }
  let traite = false;
  if (p.bilan.preuve && !p.bilan.preuve.resolu && decision.preuve !== undefined) {
    traite = true;
    noterSaisieNumerique(p.bilan.preuve, decision.preuve);
  }
  const reponses = decision.questions ?? {};
  for (const question of p.bilan.questions) {
    if (question.resolu || !(question.id in reponses)) continue;
    traite = true;
    const choix = reponses[question.id] ?? "";
    question.reponseSaisie = choix || null;
    if (choix === question.reponse) {
      question.resolu = true;
      question.correctionAffichee = false;
    } else {
      question.essais += 1;
      if (question.essais >= 2) {
        question.resolu = true;
        question.correctionAffichee = true;
      }
    }
  }
  if (p.bilan.atelier && !p.bilan.atelier.resolu && decision.atelier) {
    traite = true;
    const exercice = exerciceAtelierN3();
    let ok = true;
    for (const saisie of exercice.saisies) {
      const valeur = parserNombre(decision.atelier[saisie.id] ?? "");
      p.bilan.atelier.saisies[saisie.id] = valeur;
      if (valeur === null || Math.abs(valeur - saisie.attendu) > saisie.tolerance + 1e-9) ok = false;
    }
    p.bilan.atelier.resolu = true;
    p.bilan.atelier.credit = ok ? 1 : 0;
    p.creditAtelier = ok ? 1 : 0;
  }
  if (!traite) {
    p.erreur = "Réponds à la preuve, aux questions de lecture ou à l'atelier encore ouverts.";
    return p;
  }
  if (journaliser) p.journal.push(structuredClone(decision));
  return p;
}

function appliquerFormation(p: PartieN3, decision: Extract<DecisionN3, { type: "formation" }>, journaliser: boolean): PartieN3 {
  if (decision.issue === "faite" && !p.formationsFaites.includes(decision.id)) p.formationsFaites.push(decision.id);
  if (journaliser) p.journal.push(structuredClone(decision));
  p.recit.push({
    tour: p.tour,
    heure: p.heure,
    texte: decision.issue === "faite" ? `Formation ${decision.id} terminée.` : `Formation ${decision.id} reportée.`,
  });
  return p;
}

function appliquerTourSuivant(p: PartieN3, decision: DecisionN3, journaliser: boolean): PartieN3 {
  if (p.phase !== "bilan" || !p.bilan) {
    p.erreur = "Termine le bilan avant de continuer.";
    return p;
  }
  if (bilanIncomplet(p.bilan)) {
    p.erreur = "La preuve et les questions de lecture ne sont pas encore toutes traitées.";
    return p;
  }
  if (p.bilan.preuve) {
    p.creditsPreuves.push(creditTentative(p.bilan.preuve.resolu, p.bilan.preuve.correctionAffichee, p.bilan.preuve.essais));
    if (!p.preuvesFaites.includes(p.bilan.preuve.id)) p.preuvesFaites.push(p.bilan.preuve.id);
  }
  for (const question of p.bilan.questions) {
    p.creditsLectures.push(creditTentative(question.resolu, question.correctionAffichee, question.essais));
  }
  if (journaliser) p.journal.push(structuredClone(decision));
  p.bilansClos.push(p.bilan);
  p.bilan = null;
  if (p.tour >= NIVEAU_3.nbTours) {
    p.phase = "termine";
    p.suite = null;
    const evalScore = evaluerNiveau3(p);
    p.badgePilote = evalScore.score.passage && !p.ruptureNonExcusee;
    return p;
  }
  p.tour += 1;
  p.semaineDebut += heuresParSemaine();
  p.heure = p.semaineDebut;
  p.cloturee = false;
  p.phase = "planifier";
  p.suite = null;
  p.evenementsSemaineTires = false;
  p.maladeId = null;
  p.coupureAPoser = false;
  p.rondeDemandee = false;
  p.interventionRemM3Semaine = null;
  p.vibratoire.rondeFaiteCetteSemaine = false;
  const tache = tacheN3DuTour(p.tour);
  if (tache) p.recit.push({ tour: p.tour, heure: p.heure, texte: tache.enonce });
  return p;
}

function simuler(p: PartieN3): PartieN3 {
  if (p.cloturee) {
    p.phase = "evenements";
    p.suite = "bilan";
    return p;
  }
  assurerEvenements(p);
  if (p.tour === 5) forcerE03E04SiBesoin(p);
  const fin = p.semaineDebut + heuresParSemaine();
  let garde = 0;
  while (p.heure < fin - EPS && garde++ < 20000) {
    livrer(p);
    poserCoupureSiLibre(p);
    if (p.panne) {
      p.phase = "evenements";
      p.suite = "consignation";
      return p;
    }
    const enArret = p.indisponibleJusqua !== null && p.heure < p.indisponibleJusqua - EPS;
    const incident = incidentImminent(p);
    if (!enArret && incident.delai <= EPS) {
      ouvrirPanne(p, incident.modeId, incident.rechute);
      p.phase = "evenements";
      p.suite = "consignation";
      return p;
    }
    const limite = enArret ? Math.min(fin, p.indisponibleJusqua as number) : fin;
    const livraison = prochaineLivraison(p);
    let cible = limite;
    if (livraison !== null && livraison < cible) cible = livraison;
    if (!enArret) {
      const dtCible = cible - p.heure;
      if (incident.delai < dtCible - EPS) {
        avancerMarche(p, incident.delai);
        ouvrirPanne(p, incident.modeId, incident.rechute);
        p.phase = "evenements";
        p.suite = "consignation";
        return p;
      }
      avancerMarche(p, Math.max(0, dtCible));
    } else p.heure = cible;
    livrer(p);
    if (p.indisponibleJusqua !== null && p.heure >= p.indisponibleJusqua - EPS) {
      p.indisponibleJusqua = null;
    }
    if (p.heure >= fin - EPS) break;
  }
  if (garde >= 20000) throw new Error("Simulation niveau 3 bloquée");
  p.heure = fin;
  cloturerSamedi(p);
  if (p.panne) {
    p.phase = "evenements";
    p.suite = "consignation";
    return p;
  }
  p.phase = "evenements";
  p.suite = "bilan";
  return p;
}

function assurerEvenements(p: PartieN3): void {
  if (p.evenementsSemaineTires) return;
  p.evenementsSemaineTires = true;
  const e01 = evenementSpecialN3("E01");
  const e02 = evenementSpecialN3("E02");
  if (e01 && (e01.max_par_partie === null || p.e01Compte < e01.max_par_partie)) {
    const tirage = suivant(p.rngEvenements);
    p.rngEvenements = tirage.state;
    if (tirage.value < e01.probabilite) {
      p.coupureAPoser = true;
      p.e01Compte += 1;
    }
  }
  if (e02) {
    const tirage = suivant(p.rngEvenements);
    p.rngEvenements = tirage.state;
    if (tirage.value < e02.probabilite) {
      const qui = suivant(p.rngEvenements);
      p.rngEvenements = qui.state;
      const index = Math.min(TECHNICIENS_N3.length - 1, Math.floor(qui.value * TECHNICIENS_N3.length));
      p.maladeId = TECHNICIENS_N3[index]?.id ?? null;
      if (p.maladeId) {
        const prenom = TECHNICIENS_N3.find((t) => t.id === p.maladeId)?.prenom ?? p.maladeId;
        p.recit.push({ tour: p.tour, heure: p.heure, texte: `${prenom} est malade cette semaine.` });
      }
    }
  }
  if (!p.e08Fait && p.e08Tour === p.tour) {
    p.e08Fait = true;
    p.recit.push({ tour: p.tour, heure: p.heure, texte: "Visite d'un client avec la directrice. Aucun effet chiffré." });
  }
}

function poserCoupureSiLibre(p: PartieN3): void {
  if (!p.coupureAPoser || p.panne) return;
  if (p.indisponibleJusqua !== null && p.heure < p.indisponibleJusqua - EPS) return;
  const fin = p.semaineDebut + heuresParSemaine();
  const reste = fin - p.heure;
  if (reste <= EPS) return;
  const e01 = evenementSpecialN3("E01");
  const dureeVoulue = nombreParam(e01?.parametres, "duree_arret_ligne_h", 1);
  const rebuts = nombreParam(e01?.parametres, "nb_rebuts_bouteilles", 0);
  const duree = Math.min(dureeVoulue, reste);
  const cout = calculerCout({
    idEquipement: idGoulot(),
    detection: duree,
    attente: 0,
    reparation: 0,
    remise: 0,
    nbTechniciens: 0,
    intervenant: "interne",
    horsOuverture: false,
    pieces: [],
    rebuts,
  });
  p.compteurEvenement += 1;
  p.evenements.push({
    id_evenement: `E01-${p.e01Compte}`,
    id_equipement: "LIGNE",
    id_sous_ensemble: "",
    id_mode_defaillance: "E01",
    description: e01?.designation ?? "Coupure électrique courte",
    type_maintenance: "arret_induit_externe",
    action: "coupure",
    reparation_provisoire: false,
    hors_temps_ouverture: false,
    debut_arret_h_ouverture: p.heure,
    duree_detection_h: duree,
    duree_attente_logistique_h: 0,
    duree_reparation_active_h: 0,
    duree_remise_en_service_h: 0,
    duree_arret_totale_h: cout.ta,
    nb_techniciens: 0,
    intervenant: "interne",
    cout_pieces_eur: 0,
    cout_main_oeuvre_eur: 0,
    cout_sous_traitance_eur: 0,
    cout_direct_eur: 0,
    cout_indirect_eur: cout.coutIndirect,
    cout_total_eur: cout.coutIndirect,
    cout_arret_production_eur: cout.coutArret,
    nb_rebuts_bouteilles: rebuts,
    cout_rebuts_eur: cout.coutRebuts,
    tour: p.tour,
    rechute: false,
  });
  p.indisponibleJusqua = round4(p.heure + cout.ta);
  p.coupureAPoser = false;
}

function ouvrirPanne(p: PartieN3, modeId: string, rechute: boolean): void {
  const mode = modeQuelconque(modeId);
  const eqId = eqDeMode(modeId);
  const tirage = tirageDureesCuratives(p.rng, mode);
  p.rng = tirage.state;
  const consommation = tirerConsommation(p.rngPieces, mode.consommation_corrective);
  p.rngPieces = consommation.state;
  const pieces = consommation.pieces ?? (mode.pieces_corrective[0] ? [{ ref: mode.pieces_corrective[0], quantite: 1 }] : []);
  p.panne = {
    modeId,
    eqId,
    heure: p.heure,
    detection: tirage.detection,
    reparation: tirage.reparation,
    remise: tirage.remise,
    rechute,
    pieces,
    diagnostic: diagnosticActif(p.tour, modeId) ? etatDiagnosticInitial() : null,
    causeFournisseur: null,
  };
  p.consignation = ouvrirConsignation(p.consignation, mode);
  p.recit.push({ tour: p.tour, heure: p.heure, texte: `${mode.designation}. Consigner avant d'intervenir.` });
}

function cloturerSamedi(p: PartieN3): void {
  if (p.cloturee) return;
  realiserRonde(p);
  realiserInterventionRemM3(p);
  controlerCasseRemM3(p);
  realiserPreventifRemM1(p);
  realiserPreventifChoisi(p);
  const possession = coutPossessionSemaineN3(p.stock);
  p.budget = { ...p.budget, possessionCumuleeEur: round2(p.budget.possessionCumuleeEur + possession) };
  p.cloturee = true;
}

function realiserRonde(p: PartieN3): void {
  if (!p.surveillanceOVib) {
    p.vibratoire = oublierRonde(p.vibratoire, p.tour);
    return;
  }
  if (!p.rondeDemandee) {
    p.vibratoire = oublierRonde(p.vibratoire, p.tour);
    p.recit.push({ tour: p.tour, heure: null, texte: "Ronde vibratoire oubliée : point manquant sur la courbe." });
    return;
  }
  const meca = TECHNICIENS_N3.find((t) => t.specialite === "mecanique" && t.id !== p.maladeId);
  if (!meca) {
    p.vibratoire = oublierRonde(p.vibratoire, p.tour);
    return;
  }
  p.vibratoire = enregistrerRonde(p.vibratoire, p.tour);
  const v = vitesseSemaine(p.vibratoire.modele, p.tour, p.vibratoire.origine);
  p.heuresMoHorsEnveloppe = round2(p.heuresMoHorsEnveloppe + RONDE_VIB_H);
  p.recit.push({
    tour: p.tour,
    heure: null,
    texte: `Ronde vibratoire par ${meca.prenom} : ${v.toFixed(2)} mm/s, machine en marche, 0 h d'arrêt.`,
  });
}

function realiserInterventionRemM3(p: PartieN3): void {
  const choix = p.interventionRemM3Semaine;
  if (!choix || choix === "attendre") return;
  if (p.vibratoire.interventionFaite) return;
  if (quantiteStockN3(p.stock, "P-REM-04") < 1) {
    p.recit.push({ tour: p.tour, heure: null, texte: "Intervention REM-M3 impossible : P-REM-04 manque." });
    const verdict = evaluerBesoin(p, "P-REM-04", 1, null);
    p.dernierVerdict = verdict;
    if (verdict.rupture && verdict.arretImmediat) {
      p.ruptureNonExcusee = true;
      p.phase = "termine";
    }
    return;
  }
  const malade = p.maladeId !== null;
  const option = malade ? (choix === "sous_traitance" ? "sous_traitance" : "samedi_dimanche") : "samedi";
  const cout = coutInterventionProgrammeeRemM3(malade, option);
  consommer(p, "P-REM-04", 1);
  p.vibratoire = reinitialiserApresRemplacement(p.vibratoire, p.tour, p.seedLabel);
  p.coutMoHorsEnveloppe = round2(p.coutMoHorsEnveloppe + cout.coutMoEur);
  const mode = modeQuelconque("REM-M3");
  const detail: DetailCout = {
    ta: 0,
    heuresMainOeuvre: cout.heuresHomme,
    coutPieces: pieceParRef("P-REM-04").prix_unitaire_eur,
    coutMainOeuvre: option === "sous_traitance" ? 0 : cout.coutMoEur,
    coutSousTraitance: option === "sous_traitance" ? cout.coutMoEur : 0,
    coutDirect: round2(pieceParRef("P-REM-04").prix_unitaire_eur + cout.coutMoEur),
    penaliteHoraire: 0,
    coutArret: 0,
    coutRebuts: 0,
    coutIndirect: 0,
    coutTotal: round2(pieceParRef("P-REM-04").prix_unitaire_eur + cout.coutMoEur),
  };
  pousserEvenement(p, {
    eqId: "REM",
    mode,
    type: "preventive_conditionnelle",
    action: "remplacement",
    provisoire: false,
    hors: true,
    debut: null,
    detection: 0,
    attente: 0,
    reparation: cout.heuresCalendaire,
    remise: 0,
    intervenant: option === "sous_traitance" ? "sous_traitance" : "interne",
    nbTechniciens: option === "sous_traitance" ? 0 : malade ? 2 : 3,
    pieces: [{ ref: "P-REM-04", quantite: 1, prixUnitaire: pieceParRef("P-REM-04").prix_unitaire_eur }],
    rebuts: 0,
    cout: detail,
    rechute: false,
  });
  p.recit.push({
    tour: p.tour,
    heure: null,
    texte: `Samedi — REM-M3 programmé, ${cout.heuresHomme} h·homme, ${formatEuros(cout.coutMoEur)}, 0 h d'arrêt production.`,
  });
}

function controlerCasseRemM3(p: PartieN3): void {
  if (p.vibratoire.casse || p.vibratoire.interventionFaite) return;
  const v = vitesseSemaine(p.vibratoire.modele, p.tour, p.vibratoire.origine);
  const tirage = tirerCasseCatastrophique(p.rngCasse, v);
  p.rngCasse = tirage.state;
  if (!tirage.casse) return;
  p.vibratoire.casse = true;
  const stock = quantiteStockN3(p.stock, "P-REM-04");
  const verdict = evaluerBesoin(p, "P-REM-04", 1, null);
  p.dernierVerdict = verdict;
  if (stock < 1 && verdict.arretImmediat) {
    p.ruptureNonExcusee = true;
    p.phase = "termine";
    p.recit.push({ tour: p.tour, heure: null, texte: "Casse REM-M3 et rupture P-REM-04 : partie arrêtée." });
    return;
  }
  if (stock >= 1) consommer(p, "P-REM-04", 1);
  const mode = modeQuelconque("REM-M3");
  const cout: DetailCout = {
    ta: CASSE_REM_M3_H,
    heuresMainOeuvre: 22,
    coutPieces: stock >= 1 ? pieceParRef("P-REM-04").prix_unitaire_eur : 0,
    coutMainOeuvre: 22 * 40,
    coutSousTraitance: 0,
    coutDirect: round2((stock >= 1 ? 5750 : 0) + 880),
    penaliteHoraire: 1200,
    coutArret: CASSE_REM_M3_EUR,
    coutRebuts: 0,
    coutIndirect: CASSE_REM_M3_EUR,
    coutTotal: round2((stock >= 1 ? 5750 : 0) + 880 + CASSE_REM_M3_EUR),
  };
  pousserEvenement(p, {
    eqId: "REM",
    mode,
    type: "corrective_immediate",
    action: "remplacement",
    provisoire: false,
    hors: false,
    debut: p.heure,
    detection: 0,
    attente: 0,
    reparation: 22,
    remise: 1,
    intervenant: "interne",
    nbTechniciens: 3,
    pieces: stock >= 1 ? [{ ref: "P-REM-04", quantite: 1, prixUnitaire: 5750 }] : [],
    rebuts: 0,
    cout,
    rechute: false,
  });
  p.vibratoire = reinitialiserApresRemplacement(p.vibratoire, p.tour, p.seedLabel);
  p.recit.push({ tour: p.tour, heure: null, texte: `Casse catastrophique REM-M3 : ${CASSE_REM_M3_H} h, ${formatEuros(CASSE_REM_M3_EUR)}.` });
}

function realiserPreventifRemM1(p: PartieN3): void {
  const politique = politiqueRemM1();
  if (p.tour % politique.periode_semaines !== 0) return;
  const kit = "P-REM-02";
  if (quantiteStockN3(p.stock, kit) < 1) {
    p.recit.push({ tour: p.tour, heure: null, texte: "Samedi — préventif des joints impossible : kit absent." });
    return;
  }
  consommer(p, kit, 1);
  appliquerEffetCuratif(p, modeQuelconque("REM-M1"));
  const mode = modeQuelconque("REM-M1");
  const cout: DetailCout = {
    ta: politique.duree_h,
    heuresMainOeuvre: politique.duree_h,
    coutPieces: 600,
    coutMainOeuvre: round2(politique.cout_eur - 600),
    coutSousTraitance: 0,
    coutDirect: politique.cout_eur,
    penaliteHoraire: 0,
    coutArret: 0,
    coutRebuts: 0,
    coutIndirect: 0,
    coutTotal: politique.cout_eur,
  };
  pousserEvenement(p, {
    eqId: "REM",
    mode,
    type: "preventive_systematique",
    action: "remplacement",
    provisoire: false,
    hors: true,
    debut: null,
    detection: 0,
    attente: 0,
    reparation: politique.duree_h,
    remise: 0,
    intervenant: "interne",
    nbTechniciens: politique.nb_techniciens,
    pieces: [{ ref: kit, quantite: 1, prixUnitaire: 600 }],
    rebuts: 0,
    cout,
    rechute: false,
  });
}

function realiserPreventifChoisi(p: PartieN3): void {
  const id = p.preventifChoisi;
  p.preventifChoisi = null;
  if (!id) return;
  const action = actionParId(id);
  if (!action) return;
  const tech = technicienPreventif(action, p.maladeId);
  if (!tech) return;
  if (action.piece && quantiteStockN3(p.stock, action.piece) < 1) return;
  if (action.piece) consommer(p, action.piece, 1);
  const mo = coutMainOeuvreSamedi(action.dureeH);
  p.coutMoHorsEnveloppe = round2(p.coutMoHorsEnveloppe + mo);
  for (const modeId of action.remplacements) appliquerEffetCuratif(p, modeQuelconque(modeId));
}

function creerBilan(p: PartieN3): BilanN3 {
  const tr = p.tour * heuresParSemaine();
  const photo = photoLigneN3(p.evenements, tr);
  let preuve: PreuveN3 | null = null;
  if (p.tour === 2 && !p.preuvesFaites.includes("pc")) {
    const piece = pieceParRef("P-BOU-01");
    preuve = preuvePcN3(piece.consommation_theorique_par_semaine ?? 0.1805, piece.delai_semaines, quantiteIntervention("P-BOU-01"));
  } else if (p.tour === 3 && !p.preuvesFaites.includes("vibratoire")) {
    const point = p.vibratoire.courbe.find((item) => item.semaine === p.tour && item.valeur !== null);
    const v = point?.valeur ?? vitesseSemaine(p.vibratoire.modele, p.tour, p.vibratoire.origine);
    preuve = preuveVibratoireN3(v, p.vibratoire.modele.pente);
  } else if (p.tour === 6 && !p.preuvesFaites.includes("possession")) {
    preuve = preuvePossessionN3();
  }
  const dernier = [...p.vibratoire.courbe].reverse().find((item) => item.valeur !== null);
  const questions = questionsBilanN3(p.tour, {
    absorbeH: photo.sommeTaAbsorbe,
    repercuteH: photo.sommeTaRepercuteHorsRem,
    ai: photo.parMachine.REM?.Ai ?? null,
    ao: photo.parMachine.REM?.Ao ?? 0,
    pente: p.tour >= 3 ? p.vibratoire.modele.pente : null,
    v: dernier?.valeur ?? null,
  });
  const atelier =
    p.tour === 8
      ? { saisies: {} as Record<string, number | null>, resolu: false, credit: 0 }
      : null;
  return { tour: p.tour, tr, photo, preuve, questions, atelier };
}

function bilanIncomplet(bilan: BilanN3): boolean {
  if (bilan.preuve && !bilan.preuve.resolu) return true;
  if (bilan.questions.some((q) => !q.resolu)) return true;
  if (bilan.atelier && !bilan.atelier.resolu) return true;
  return false;
}

function noterSaisieNumerique(preuve: PreuveN3, brut: string): void {
  const valeur = parserNombre(brut);
  preuve.valeurSaisie = valeur;
  if (valeur !== null && Math.abs(valeur - preuve.attendu) <= preuve.tolerance + 1e-9) {
    preuve.resolu = true;
    preuve.correctionAffichee = false;
    return;
  }
  preuve.essais += 1;
  if (preuve.essais >= 2) {
    preuve.resolu = true;
    preuve.correctionAffichee = true;
  }
}

function besoinsReference(p: PartieN3): LigneAchat[] {
  const lignes: LigneAchat[] = [];
  if (p.tour === 1) {
    lignes.push({ ref: "P-REM-03", qte: 1, delai: "standard" });
    lignes.push({ ref: "P-REM-04", qte: 1, delai: "standard" });
  }
  for (const piece of usine.pieces) {
    const stock = quantiteStockN3(p.stock, piece.ref);
    const encours = quantiteEnCommandeN3(p, piece.ref);
    if (estPieceCritiqueN3(piece.ref)) {
      const pc = p.pcParRef[piece.ref] ?? pcCorrige(piece.ref);
      if (piece.ref === "P-REM-04") continue;
      if (stock + encours <= pc) {
        const q = Math.max(1, pc + 1 - stock - encours);
        if (!lignes.some((l) => l.ref === piece.ref)) lignes.push({ ref: piece.ref, qte: q, delai: "standard" });
      }
    } else if (stock + encours < piece.stock_mini) {
      lignes.push({ ref: piece.ref, qte: piece.stock_mini - stock - encours, delai: "standard" });
    }
  }
  return lignes;
}

function choixReference(p: PartieN3): ChoixN3 {
  const panne = p.panne;
  if (!panne) throw new Error("Intervention sans panne");
  const mode = modeQuelconque(panne.modeId);
  const sains = TECHNICIENS_N3.filter((tech) => tech.id !== p.maladeId);
  const specialistes = sains.filter((tech) => tech.specialite === mode.specialite);
  const pool = specialistes.length > 0 ? specialistes : sains;
  const interne = pool.length > 0;
  const besoin = mode.mttr_actif_h >= 10 ? 2 : 1;
  const assez = panne.pieces.every((piece) => quantiteStockN3(p.stock, piece.ref) >= piece.quantite);
  const approvisionnement = panne.pieces.length === 0 || assez ? "stock" : "express";
  const lignes: LigneAchat[] =
    approvisionnement === "stock" ? [] : panne.pieces.map((piece) => ({ ref: piece.ref, qte: piece.quantite, delai: "express" as const }));
  return {
    nature: "curatif",
    intervenant: interne ? "interne" : "sous_traitance",
    approvisionnement,
    techniciens: interne ? pool.slice(0, Math.min(besoin, pool.length)).map((tech) => tech.id) : [],
    epi: [...(mode.epi ?? [])],
    demandes: demandesPourPlafond(p.budget.cumulPiecesEur, lignes),
  };
}

function poserCommande(p: PartieN3, ref: string, qte: number, delai: "standard" | "express", prixUnitaire: number): void {
  const piece = pieceParRef(ref);
  const retard = delai === "standard" && tirerE03(p);
  const delaiH = delai === "express" ? delaiExpressHeures(piece) : delaiStandardHeuresPiece(piece) + (retard ? 80 : 0);
  p.compteurCommande += 1;
  p.commandes.push({
    id: `C${p.compteurCommande}`,
    ref,
    qte,
    delai,
    prixUnitaire,
    heureCommande: p.heure,
    heureArrivee: round4(p.heure + delaiH),
    livree: false,
    retard,
    fausse: false,
  });
}

function tirerE03(p: PartieN3): boolean {
  const e03 = evenementSpecialN3("E03");
  const tirage = suivant(p.rngRetard);
  p.rngRetard = tirage.state;
  const retard = tirage.value < (e03?.probabilite ?? 0.1);
  if (retard) p.e03Vu = true;
  return retard;
}

function forcerE03E04SiBesoin(p: PartieN3): void {
  if (p.e03Vu || p.e04Vu) return;
  const ouverte = p.commandes.find((c) => !c.livree && c.delai === "standard");
  if (ouverte) {
    ouverte.retard = true;
    ouverte.heureArrivee = round4(ouverte.heureArrivee + 80);
    p.e03Vu = true;
    p.recit.push({ tour: p.tour, heure: p.heure, texte: `E03 forcé : retard fournisseur sur ${ouverte.ref}. Express +50 % ou attendre.` });
    return;
  }
  p.e04Vu = true;
  p.recit.push({ tour: p.tour, heure: p.heure, texte: "E04 forcé : une livraison pourra être fausse. Express +50 % ou attendre." });
}

function livrer(p: PartieN3): void {
  for (const commande of p.commandes) {
    if (commande.livree || commande.heureArrivee > p.heure + EPS) continue;
    commande.livree = true;
    const e04 = evenementSpecialN3("E04");
    const tirage = suivant(p.rngEvenements);
    p.rngEvenements = tirage.state;
    const forcee = p.tour === 5 && !p.e03Vu && !p.e04Vu;
    if (tirage.value < (e04?.probabilite ?? 0.03) || forcee) {
      commande.fausse = true;
      p.e04Vu = true;
      if (p.panne) p.panne.causeFournisseur = "e04";
      p.recit.push({ tour: p.tour, heure: commande.heureArrivee, texte: `E04 : pièce livrée fausse (${commande.ref}).` });
      continue;
    }
    if (commande.retard && p.panne) p.panne.causeFournisseur = "e03";
    const deja = p.stock.find((lot) => lot.ref === commande.ref && Math.abs(lot.prixUnitaire - commande.prixUnitaire) < 1e-6);
    if (deja) deja.qte += commande.qte;
    else p.stock.push({ ref: commande.ref, qte: commande.qte, prixUnitaire: commande.prixUnitaire });
    noterAlerte(p, commande.ref);
  }
}

function prochaineLivraison(p: PartieN3): number | null {
  let meilleure: number | null = null;
  for (const commande of p.commandes) {
    if (commande.livree || commande.heureArrivee <= p.heure + EPS) continue;
    if (meilleure === null || commande.heureArrivee < meilleure) meilleure = commande.heureArrivee;
  }
  return meilleure;
}

function incidentImminent(p: PartieN3): { delai: number; modeId: string; rechute: boolean } {
  let delai = Number.POSITIVE_INFINITY;
  let modeId = "";
  for (const { mode } of tousLesModes()) {
    if (mode.id_mode === "REM-M3") continue;
    if (p.suspendus.includes(mode.id_mode)) continue;
    const d = (p.prochainAge[mode.id_mode] ?? 0) - (p.age[mode.id_mode] ?? 0);
    if (d < delai) {
      delai = d;
      modeId = mode.id_mode;
    }
  }
  return { delai, modeId, rechute: false };
}

function avancerMarche(p: PartieN3, dt: number): void {
  if (dt <= 0) return;
  p.heure += dt;
  for (const { mode } of tousLesModes()) {
    if (mode.id_mode === "REM-M3") continue;
    p.age[mode.id_mode] = (p.age[mode.id_mode] ?? 0) + dt;
  }
}

function appliquerEffetCuratif(p: PartieN3, mode: ModeDefaillance): void {
  if (mode.id_mode === "REM-M3") {
    p.age[mode.id_mode] = 0;
    p.prochainAge[mode.id_mode] = Number.POSITIVE_INFINITY;
    return;
  }
  if (mode.effet_correctif === "renouvellement") {
    p.age[mode.id_mode] = 0;
    const tirage = tirageRenouvellement(p.rng, mode);
    p.rng = tirage.state;
    p.prochainAge[mode.id_mode] = tirage.age;
    return;
  }
  const tirage = tirageReparationMinimale(p.rng, mode, p.age[mode.id_mode] ?? 0);
  p.rng = tirage.state;
  p.prochainAge[mode.id_mode] = tirage.age;
}

function evaluerBesoin(p: PartieN3, ref: string, quantite: number, cause: CauseRupture): VerdictRuptureN3 {
  return evaluerRuptureCritique({
    tour: p.tour,
    ref,
    stockDisponible: quantiteStockN3(p.stock, ref),
    quantiteRequise: quantite,
    surveillanceOVib: p.surveillanceOVib,
    casseRemM3: p.vibratoire.casse,
    interventionProgrammeeRemM3: p.interventionRemM3Semaine !== null && p.interventionRemM3Semaine !== "attendre",
    cause: causeRuptureN3(p, ref, cause),
    pcRegle: p.pcParRef[ref] ?? 0,
    pcCorrige: estPieceCritiqueN3(ref) ? pcCorrige(ref) : 0,
    commandeDesQueStockSousPc: p.commandeDesAlerte[ref] === true,
  });
}

/** E03/E04 restent la cause tant que la commande retardée ou la livraison fausse explique le stock manquant. */
function causeRuptureN3(p: PartieN3, ref: string, causePanne: CauseRupture): CauseRupture {
  if (causePanne === "e03" || causePanne === "e04") return causePanne;
  if (p.commandes.some((commande) => commande.ref === ref && commande.fausse)) return "e04";
  if (p.commandes.some((commande) => commande.ref === ref && commande.retard && !commande.livree)) return "e03";
  return null;
}

function noterAlerte(p: PartieN3, ref: string): void {
  if (!estPieceCritiqueN3(ref)) return;
  const pc = p.pcParRef[ref];
  if (pc === undefined) return;
  if (!alertePointCommande(quantiteStockN3(p.stock, ref), pc)) return;
  if (p.tourAlerte[ref] === undefined) p.tourAlerte[ref] = p.tour;
}

function noterCommandeAlerte(p: PartieN3, ref: string): void {
  if (!estPieceCritiqueN3(ref)) return;
  noterAlerte(p, ref);
  const alerte = p.tourAlerte[ref];
  // L'alerte tombe souvent en cours de semaine : la commande du planning suivant compte encore comme « dès stock ≤ PC ».
  if (alerte === p.tour || alerte === p.tour - 1) p.commandeDesAlerte[ref] = true;
}

function consommer(p: PartieN3, ref: string, qte: number): void {
  let reste = qte;
  for (const lot of p.stock) {
    if (lot.ref !== ref || lot.qte <= 0 || reste <= 0) continue;
    const prend = Math.min(lot.qte, reste);
    lot.qte -= prend;
    reste -= prend;
  }
  if (reste > 0) throw new Error(`Stock ${ref} insuffisant`);
  noterAlerte(p, ref);
}

interface ChiffreArgs {
  detection: number;
  attente: number;
  reparation: number;
  remise: number;
  pieces: PieceFacturee[];
  rebuts: number;
  intervenant: "interne" | "sous_traitance";
  nbTechniciens: number;
}

function chiffrer(eqId: string, panne: PanneN3, brut: ChiffreArgs) {
  const coupe = tronquer(brut.detection, brut.attente, brut.reparation, brut.remise, panne.heure, NIVEAU_3.nbTours * heuresParSemaine());
  const pieceArrivee = coupe.attente + EPS >= brut.attente;
  const reparationFaite = pieceArrivee && coupe.reparation + EPS >= brut.reparation;
  const cout = calculerCout({
    idEquipement: eqId,
    detection: coupe.detection,
    attente: coupe.attente,
    reparation: coupe.reparation,
    remise: coupe.remise,
    nbTechniciens: brut.nbTechniciens,
    intervenant: brut.intervenant,
    horsOuverture: false,
    pieces: pieceArrivee ? brut.pieces : [],
    rebuts: reparationFaite ? brut.rebuts : 0,
  });
  return { ...coupe, cout, pieceArrivee, reparationFaite };
}

function tronquer(detection: number, attente: number, reparation: number, remise: number, debut: number, horizon: number) {
  let reste = Math.max(0, horizon - debut);
  const prendre = (valeur: number) => {
    const retenu = Math.min(valeur, Math.max(0, reste));
    reste = round4(reste - retenu);
    return round4(retenu);
  };
  const out = { detection: prendre(detection), attente: prendre(attente), reparation: prendre(reparation), remise: prendre(remise) };
  const plein = Math.abs(detection + attente + reparation + remise - (out.detection + out.attente + out.reparation + out.remise)) < 1e-4;
  return { ...out, tronque: !plein };
}

function pousserEvenement(
  p: PartieN3,
  args: {
    eqId: string;
    mode: ModeDefaillance;
    type: string;
    action: string;
    provisoire: boolean;
    hors: boolean;
    debut: number | null;
    detection: number;
    attente: number;
    reparation: number;
    remise: number;
    intervenant: "interne" | "sous_traitance";
    nbTechniciens: number;
    pieces: PieceFacturee[];
    rebuts: number;
    cout: DetailCout;
    rechute: boolean;
  },
): void {
  p.compteurEvenement += 1;
  p.evenements.push({
    id_evenement: `PA${p.compteurEvenement}`,
    id_equipement: args.eqId,
    id_sous_ensemble: args.mode.id_sous_ensemble,
    id_mode_defaillance: args.mode.id_mode,
    description: args.mode.designation,
    type_maintenance: args.type,
    action: args.action,
    reparation_provisoire: args.provisoire,
    hors_temps_ouverture: args.hors,
    debut_arret_h_ouverture: args.debut,
    duree_detection_h: args.detection,
    duree_attente_logistique_h: args.attente,
    duree_reparation_active_h: args.reparation,
    duree_remise_en_service_h: args.remise,
    duree_arret_totale_h: args.hors ? 0 : args.cout.ta,
    nb_techniciens: args.nbTechniciens,
    intervenant: args.intervenant,
    cout_pieces_eur: args.cout.coutPieces,
    cout_main_oeuvre_eur: args.cout.coutMainOeuvre,
    cout_sous_traitance_eur: args.cout.coutSousTraitance,
    cout_direct_eur: args.cout.coutDirect,
    cout_indirect_eur: args.cout.coutIndirect,
    cout_total_eur: args.cout.coutTotal,
    cout_arret_production_eur: args.cout.coutArret,
    nb_rebuts_bouteilles: args.rebuts,
    cout_rebuts_eur: args.cout.coutRebuts,
    tour: p.tour,
    rechute: args.rechute,
  });
}

function tousLesModes(): { eqId: string; mode: ModeDefaillance }[] {
  const liste: { eqId: string; mode: ModeDefaillance }[] = [];
  for (const eq of usine.equipements) for (const mode of eq.modes) liste.push({ eqId: eq.id_equipement, mode });
  return liste;
}

function eqDeMode(id: string): string {
  const trouve = tousLesModes().find((item) => item.mode.id_mode === id);
  if (!trouve) throw new Error(`Mode ${id} introuvable`);
  return trouve.eqId;
}

function nombreParam(parametres: Record<string, unknown> | undefined, cle: string, sinon: number): number {
  const valeur = parametres?.[cle];
  return typeof valeur === "number" ? valeur : sinon;
}

function moyenne(valeurs: readonly number[]): number {
  if (valeurs.length === 0) return 0;
  return valeurs.reduce((s, v) => s + v, 0) / valeurs.length;
}

function moyenneCreditsPreuves(p: PartieN3): number {
  const poids: Record<PreuveN3["id"], number> = { pc: 4, vibratoire: 2, possession: 2 };
  let obtenu = 0;
  let total = 0;
  for (const bilan of p.bilansClos) {
    if (!bilan.preuve) continue;
    const credit = creditTentative(bilan.preuve.resolu, bilan.preuve.correctionAffichee, bilan.preuve.essais);
    obtenu += poids[bilan.preuve.id] * credit;
    total += poids[bilan.preuve.id];
  }
  if (p.bilan?.preuve) {
    const credit = creditTentative(p.bilan.preuve.resolu, p.bilan.preuve.correctionAffichee, p.bilan.preuve.essais);
    obtenu += poids[p.bilan.preuve.id] * credit;
    total += poids[p.bilan.preuve.id];
  }
  return total === 0 ? 0 : obtenu / total;
}

function creditReglagePc(p: PartieN3): number {
  const justes = PIECES_CRITIQUES_N3.filter((ref) => p.pcParRef[ref] === pcCorrige(ref)).length;
  return justes / PIECES_CRITIQUES_N3.length;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function round4(n: number): number {
  return Math.round(n * 10000) / 10000;
}

export { ACTIONS_PREVENTIVES, formationN3DuTour };
