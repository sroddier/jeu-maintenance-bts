import { graineConsommation, tirerConsommation, type PieceTiree } from "./consommation";
import { calculerCout, type DetailCout, type PieceFacturee } from "./couts";
import { formatEuros, formatHeures, libelleHoraire } from "./format";
import { tirageDureesCuratives, tirageRenouvellement, tirageReparationMinimale } from "./fiabilite";
import { aoGoulot, ORDRE_LIGNE, photoLigne, type EvenementPhoto, type PhotoLigne } from "./ligne-n2";
import { rebutsCuratif } from "./niveau1";
import {
  NIVEAU_2,
  TECHNICIENS_N2,
  confortManquant,
  demandesPourPlafond,
  delaiExpressHeures,
  delaiStandardHeuresPiece,
  epiComplet,
  horsSpecialite,
  idGoulot,
  obligatoiresVerrouilles,
  preparerBon,
  reparationMajoree,
  retardHeures,
  technicienParId,
  type DemandeDepassement,
  type LigneAchat,
  type QuestionNote,
  type ScoreNiveau2,
  OUTILS_QUETE,
  calculerScoreNiveau2,
} from "./niveau2-regles";
import { ORDRE_QUETE_MODE, queteParId, queteReussie } from "./quetes";
import { graineDepuisTexte, suivant } from "./prng";
import {
  appliquerBadgesAuxChamps,
  estClePreuve,
  estIdFormation,
  etatFormationsInitial,
  formationParId,
  noterFormationProposee,
  obtenirBadge,
  reporterFormation,
  type ClePreuve,
  type EtatFormations,
  type IdFormation,
} from "./formations-n2";
import {
  MINI_DEFIS,
  competencesInitiales,
  competencesValides,
  defiParId,
  defiPropose,
  type EtatCompetences,
} from "./competences-n2";
import {
  ageInitialNiveau2,
  arbitrageReference,
  actionPreventif,
  choixArbitrageValide,
  estActionPreventif,
  mainOeuvreSamedi,
  plafondPiecesDepasse,
  tacheSemaine,
  varieteInitiale,
  varieteValide,
  type EtatVariete,
} from "./variete-n2";
import {
  PENALITE_DIAGNOSTIC_H,
  designationMode,
  diagnosticActif,
  etatDiagnosticInitial,
  ficheDiagnostic,
  libelleFamille,
  supplementDiagnostic,
  type EtatDiagnostic,
  type FamilleDiagnostic,
} from "./diagnostic-n2";
import {
  correctionQcm,
  creditQcm,
  genererQcmLecture,
  preuvesApresCloture,
  type QcmLecture,
} from "./lecture-qcm";
import { ChampCalcul, creditCalcul, evaluerCalcul, nouveauChampCalcul, type ContexteCalcul } from "./saisie-niveau2";
import type { EvenementSpecial, ModeDefaillance } from "./types";
import {
  depannageAutorise,
  heuresParSemaine,
  pieceParRef,
  politiqueRemM1,
  regleDepannage,
  tauxPossessionSemaine,
  usine,
} from "./usine";

const EPS = 1e-6;

export type PhaseN2 = "goulot" | "planifier" | "quete" | "evenements" | "intervenir" | "bilan" | "termine";

export interface LotN2 {
  ref: string;
  qte: number;
  prixUnitaire: number;
}

export interface CommandeN2 {
  id: string;
  ref: string;
  qte: number;
  delai: "standard" | "express";
  prixUnitaire: number;
  heureCommande: number;
  heureArrivee: number;
  livree: boolean;
  retard: boolean;
}

export interface EvenementN2 extends EvenementPhoto {
  id_evenement: string;
  id_sous_ensemble: string;
  id_mode_defaillance: string;
  description: string;
  action: string;
  reparation_provisoire: boolean;
  debut_arret_h_ouverture: number | null;
  duree_detection_h: number;
  duree_reparation_active_h: number;
  duree_remise_en_service_h: number;
  nb_techniciens: number;
  intervenant: "interne" | "sous_traitance";
  cout_pieces_eur: number;
  cout_main_oeuvre_eur: number;
  cout_sous_traitance_eur: number;
  tour: number;
  rechute: boolean;
}

export interface PanneN2 {
  modeId: string;
  eqId: string;
  heure: number;
  detection: number;
  reparation: number;
  remise: number;
  rechute: boolean;
  tbfPrecedent: number;
  pieces: PieceTiree[];
  /** Null avant la semaine 4, ou sur une sauvegarde d'avant le diagnostic. */
  diagnostic: EtatDiagnostic | null;
  /** Mini-défi proposé pour cette panne. Clos quand il est réussi ou après deux erreurs. */
  defiId: string | null;
  defiClos: boolean;
  defiEssais: number;
  defiMessage: string | null;
}

export interface DiffereN2 {
  modeId: string;
  rep: number;
  rem: number;
  pieces: PieceTiree[];
}

export interface ReapparitionN2 {
  modeId: string;
  heure: number;
}

export interface LigneRecitN2 {
  tour: number;
  heure: number | null;
  texte: string;
}

export interface ChoixN2 {
  nature: "palliatif" | "curatif";
  intervenant: "interne" | "sous_traitance";
  approvisionnement: "stock" | "express" | "standard";
  curatifDiffere: boolean;
  techniciens: string[];
  epi: string[];
  demandes: DemandeDepassement[];
}

export interface DevisN2 {
  erreur: string | null;
  detection: number;
  attente: number;
  reparation: number;
  remise: number;
  pieces: PieceFacturee[];
  rebuts: number;
  depuisStock: boolean;
  cout: DetailCout | null;
  tronque: boolean;
  horsSpecialite: boolean;
  confort: boolean;
  achat: ReturnType<typeof preparerBon> | null;
}

export interface BilanN2 {
  tour: number;
  tr: number;
  photo: PhotoLigne;
  champs: ChampCalcul[];
  /** Questions de lecture. Vide pendant la preuve, et tant que le badge manque. */
  qcm: QcmLecture[];
}

export interface EtatPreuves {
  /** Familles dont la saisie de preuve est déjà close. Remises à zéro à chaque partie. */
  faites: ClePreuve[];
}

export interface RetourQuete {
  outil: string;
  reussie: boolean;
  bonnes: string[];
}

export type DecisionN2 =
  | { type: "goulot"; equipement: string }
  | { type: "planning"; commandes: LigneAchat[]; demandes: DemandeDepassement[]; preventif?: string | null; arbitrage?: string }
  | { type: "quete"; reponses: [string, string] | null }
  | { type: "lire" }
  | { type: "diagnostic"; famille?: FamilleDiagnostic; mode?: string }
  | { type: "mini-defi"; reponse: string }
  | { type: "intervention"; choix: ChoixN2 }
  | { type: "saisie"; valeurs: Record<string, string>; qcm?: Record<string, string> }
  | { type: "tour-suivant" }
  | { type: "formation"; id: IdFormation; issue: "badge" | "reportee" };

export interface PartieN2 {
  version: 1;
  niveau: 2;
  seedLabel: string;
  seed: number;
  pseudo: string;
  rng: number;
  rngPieces: number;
  rngEvenements: number;
  rngRetard: number;
  tour: number;
  phase: PhaseN2;
  suite: "intervenir" | "bilan" | null;
  heure: number;
  semaineDebut: number;
  cloturee: boolean;
  age: Record<string, number>;
  prochainAge: Record<string, number>;
  suspendus: string[];
  differes: DiffereN2[];
  reapparitions: ReapparitionN2[];
  indisponibleJusqua: number | null;
  dernierRedemarrage: number;
  stock: LotN2[];
  commandes: CommandeN2[];
  evenements: EvenementN2[];
  recit: LigneRecitN2[];
  panne: PanneN2 | null;
  bilan: BilanN2 | null;
  bilansClos: BilanN2[];
  possessionCumulee: number;
  enveloppeEur: number;
  cumulPiecesEur: number;
  passationCumulee: number;
  sousTraitanceCumulee: number;
  compteurEvenement: number;
  compteurCommande: number;
  debloques: string[];
  fileQuetes: string[];
  queteCourante: string | null;
  queteFaiteCeTour: boolean;
  derniereQuete: RetourQuete | null;
  goulotChoisi: string | null;
  goulotJuste: boolean;
  maladeId: string | null;
  evenementsSemaineTires: boolean;
  coupureAPoser: boolean;
  e01Compte: number;
  notesBon: QuestionNote[];
  notesDepassement: QuestionNote[];
  journal: DecisionN2[];
  /** Badges, reports et formations déjà ouvertes dans le tour. Remis à zéro à chaque partie. */
  formations: EtatFormations;
  /** Preuves de calcul déjà faites. Remises à zéro à chaque partie, avec les QCM des bilans. */
  preuves: EtatPreuves;
  /** Jauges et mini-défis. Remis à zéro à chaque partie. Aucun effet sur la note. */
  competences: EtatCompetences;
  /** Arbitrages de la semaine et préventifs du samedi. Remis à zéro à chaque partie. */
  variete: EtatVariete;
  erreur: string | null;
}

export function demarrerNiveau2(seedLabel: string, pseudo: string): PartieN2 {
  const seed = graineDepuisTexte(seedLabel);
  let rng = seed;
  const age: Record<string, number> = {};
  const prochainAge: Record<string, number> = {};
  for (const { mode } of tousLesModes()) {
    const age0 = ageInitialNiveau2(mode);
    age[mode.id_mode] = age0;
    const usure = age0 > 0;
    const tirage =
      mode.effet_correctif === "reparation_minimale" || usure
        ? tirageReparationMinimale(rng, mode, age0)
        : tirageRenouvellement(rng, mode);
    rng = tirage.state;
    prochainAge[mode.id_mode] = tirage.age;
  }
  return {
    version: 1,
    niveau: 2,
    seedLabel: seedLabel.trim(),
    seed,
    pseudo: pseudo.trim(),
    rng,
    rngPieces: graineConsommation(seed),
    rngEvenements: graineDepuisTexte(`${seed}:n2-evenements`),
    rngRetard: graineDepuisTexte(`${seed}:n2-retards`),
    tour: 1,
    phase: "goulot",
    suite: null,
    heure: 0,
    semaineDebut: 0,
    cloturee: false,
    age,
    prochainAge,
    suspendus: [],
    differes: [],
    reapparitions: [],
    indisponibleJusqua: null,
    dernierRedemarrage: 0,
    stock: usine.pieces.map((piece) => ({ ref: piece.ref, qte: piece.stock_initial, prixUnitaire: piece.prix_unitaire_eur })),
    commandes: [],
    evenements: [],
    recit: [],
    panne: null,
    bilan: null,
    bilansClos: [],
    possessionCumulee: 0,
    enveloppeEur: 0,
    cumulPiecesEur: 0,
    passationCumulee: 0,
    sousTraitanceCumulee: 0,
    compteurEvenement: 0,
    compteurCommande: 0,
    debloques: [],
    fileQuetes: [],
    queteCourante: null,
    queteFaiteCeTour: false,
    derniereQuete: null,
    goulotChoisi: null,
    goulotJuste: false,
    maladeId: null,
    evenementsSemaineTires: false,
    coupureAPoser: false,
    e01Compte: 0,
    notesBon: [],
    notesDepassement: [],
    journal: [],
    formations: etatFormationsInitial(),
    preuves: { faites: [] },
    competences: competencesInitiales(),
    variete: varieteInitiale(),
    erreur: null,
  };
}

export function appliquerNiveau2(partie: PartieN2, decision: DecisionN2, journaliser = true): PartieN2 {
  const p = structuredClone(partie);
  p.erreur = null;
  switch (decision.type) {
    case "goulot":
      return appliquerGoulot(p, decision, journaliser);
    case "planning":
      return appliquerPlanning(p, decision, journaliser);
    case "quete":
      return appliquerQuete(p, decision, journaliser);
    case "lire":
      return appliquerLire(p, decision, journaliser);
    case "diagnostic":
      return appliquerDiagnostic(p, decision, journaliser);
    case "mini-defi":
      return appliquerMiniDefi(p, decision, journaliser);
    case "intervention":
      return appliquerIntervention(p, decision.choix, decision, journaliser);
    case "saisie":
      return appliquerSaisie(p, decision, journaliser);
    case "tour-suivant":
      return appliquerTourSuivant(p, decision, journaliser);
    case "formation":
      return appliquerFormation(p, decision, journaliser);
    default:
      p.erreur = "Décision inconnue.";
      return p;
  }
}

export function jouerNiveau2(seedLabel: string, politique: (p: PartieN2) => DecisionN2, maxEtapes = 800): PartieN2 {
  let p = demarrerNiveau2(seedLabel, "simulation");
  let etapes = 0;
  while (p.phase !== "termine") {
    if (++etapes > maxEtapes) throw new Error(`Partie niveau 2 bloquée en phase ${p.phase}, tour ${p.tour}`);
    p = appliquerNiveau2(p, politique(p));
    if (p.erreur) throw new Error(`${p.erreur} (phase ${p.phase}, tour ${p.tour})`);
  }
  return p;
}

export function rejouerNiveau2(seedLabel: string, pseudo: string, journal: readonly DecisionN2[]): PartieN2 {
  let p = demarrerNiveau2(seedLabel, pseudo);
  for (const decision of journal) p = appliquerNiveau2(p, decision, false);
  return p;
}

export function quantiteStockN2(p: PartieN2, ref: string): number {
  return p.stock.filter((lot) => lot.ref === ref).reduce((somme, lot) => somme + lot.qte, 0);
}

export function quantiteEnCommandeN2(p: PartieN2, ref: string): number {
  return p.commandes.filter((commande) => commande.ref === ref && !commande.livree).reduce((somme, commande) => somme + commande.qte, 0);
}

export function besoinsStock(p: PartieN2): LigneAchat[] {
  const lignes: LigneAchat[] = [];
  for (const piece of usine.pieces) {
    const gap = piece.stock_mini - quantiteStockN2(p, piece.ref) - quantiteEnCommandeN2(p, piece.ref);
    if (gap > 0) lignes.push({ ref: piece.ref, qte: gap, delai: "standard" });
  }
  return lignes;
}

export function coutGlobalNote(p: PartieN2): number {
  const interventions = p.evenements.reduce((somme, ev) => somme + ev.cout_total_eur, 0);
  return round2(interventions + p.passationCumulee);
}

export function photoPartie(p: PartieN2, tr = p.tour * heuresParSemaine()): PhotoLigne {
  return photoLigne(p.evenements, tr);
}

export function evaluerNiveau2(p: PartieN2): { photo: PhotoLigne; coutGlobal: number; coutReference: number; score: ScoreNiveau2 } {
  const photo = photoPartie(p, NIVEAU_2.nbTours * heuresParSemaine());
  const reference = jouerNiveau2(p.seedLabel, politiqueReferenceN2);
  const calculs = creditsIndicateurs(p.bilansClos);
  const coutGlobal = coutGlobalNote(p);
  const coutReference = coutGlobalNote(reference);
  const score = calculerScoreNiveau2({
    aoGoulotPct: aoGoulot(photo),
    trsPct: photo.trs,
    coutGlobal,
    coutReference,
    calculs,
    bons: p.notesBon,
    depassements: p.notesDepassement,
    goulotPremierCoup: p.goulotJuste,
  });
  return { photo, coutGlobal, coutReference, score };
}

export function politiqueReferenceN2(p: PartieN2): DecisionN2 {
  if (p.phase === "goulot") return { type: "goulot", equipement: idGoulot() };
  if (p.phase === "planifier") {
    const commandes = besoinsStock(p);
    return {
      type: "planning",
      commandes,
      demandes: demandesPourPlafond(p.cumulPiecesEur, commandes),
      preventif: null,
      arbitrage: arbitrageReference(p.tour) ?? undefined,
    };
  }
  if (p.phase === "quete" && p.queteCourante) {
    const quete = queteParId(p.queteCourante);
    return { type: "quete", reponses: [quete.questions[0].bonne, quete.questions[1].bonne] };
  }
  if (p.phase === "evenements") return { type: "lire" };
  if (p.phase === "intervenir" && p.panne) {
    if (p.panne.diagnostic && p.panne.diagnostic.etape !== "resolu") {
      const fiche = ficheDiagnostic(p.panne.modeId);
      if (p.panne.diagnostic.etape === "famille") return { type: "diagnostic", famille: fiche.famille };
      return { type: "diagnostic", mode: fiche.modeId };
    }
    if (p.panne.defiId && !p.panne.defiClos) return { type: "mini-defi", reponse: defiParId(p.panne.defiId).reponse };
    return { type: "intervention", choix: choixReference(p) };
  }
  if (p.phase === "bilan" && p.bilan && bilanIncomplet(p.bilan)) {
    const valeurs: Record<string, string> = {};
    for (const champ of p.bilan.champs) if (!champ.resolu) valeurs[champ.id] = String(champ.attendu);
    const qcm: Record<string, string> = {};
    for (const question of p.bilan.qcm ?? []) if (!question.resolu) qcm[question.id] = question.reponse;
    return { type: "saisie", valeurs, qcm };
  }
  return { type: "tour-suivant" };
}

export function devisInterventionN2(p: PartieN2, choix: ChoixN2): DevisN2 {
  if (!p.panne) return devisVide("Aucune panne à traiter.");
  const fiche = ficheMode(p.panne.modeId);
  const mode = fiche.mode;
  if (!epiComplet(mode, choix.epi)) {
    return devisVide("EPI incomplets ou inadaptés à ce mode. L'intervention reste bloquée, sans malus.");
  }
  const verrous = obligatoiresVerrouilles(mode, p.debloques);
  if (choix.intervenant === "interne" && verrous.length > 0) {
    return devisVide(`Outil verrouillé (${verrous.join(", ")}). L'intervention interne est interdite tant que la quête n'est pas réussie. La sous-traitance reste possible.`);
  }
  if (choix.intervenant === "interne") {
    if (choix.techniciens.length === 0) return devisVide("Choisis au moins un technicien.");
    if (choix.techniciens.some((id) => id === p.maladeId)) return devisVide("Ce technicien est malade cette semaine.");
    if (new Set(choix.techniciens).size !== choix.techniciens.length) return devisVide("Un technicien ne peut pas être compté deux fois.");
  }
  const palliatif = choix.nature === "palliatif";
  if (palliatif && !depannageAutorise(mode)) return devisVide(`Dépannage provisoire impossible pour ${mode.id_mode}.`);
  const hors = choix.intervenant === "interne" && horsSpecialite(mode, choix.techniciens);
  const confort = choix.intervenant === "interne" && confortManquant(mode, p.debloques);
  const baseReparation = palliatif ? regleDepannage(mode).duree_reparation_active_h : p.panne.reparation;
  const reparation = reparationMajoree(baseReparation, hors, confort, palliatif);
  const piecesPanne = palliatif ? [] : p.panne.pieces;
  let achat: ReturnType<typeof preparerBon> | null = null;
  let attente = 0;
  let pieces: PieceFacturee[] = [];
  let depuisStock = false;
  if (piecesPanne.length === 0) {
    attente = choix.intervenant === "sous_traitance" ? usine.couts.sous_traitance_delai_arrivee_h : 0;
  } else if (choix.approvisionnement === "stock") {
    for (const piece of piecesPanne) {
      if (quantiteStockN2(p, piece.ref) < piece.quantite) {
        return devisVide(`Stock insuffisant : ${piece.ref} demande ${piece.quantite}, magasin ${quantiteStockN2(p, piece.ref)}.`);
      }
    }
    attente = 0.25;
    depuisStock = true;
    pieces = piecesPanne.map((piece) => ({ ref: piece.ref, quantite: piece.quantite, prixUnitaire: prixMoyen(p, piece.ref, piece.quantite) }));
  } else {
    const delaiAchat: "standard" | "express" = choix.approvisionnement === "express" ? "express" : "standard";
    const lignes = piecesPanne.map((piece) => ({ ref: piece.ref, qte: piece.quantite, delai: delaiAchat }));
    achat = preparerBon(p.cumulPiecesEur, lignes, choix.demandes);
    if (achat.lignes.some((ligne) => !ligne.acceptee)) {
      return devisVide("Cette pièce ferait dépasser le plafond de 7 000 €. Remplis la demande de dépassement, ou choisis une autre solution.");
    }
    attente = Math.max(
      ...piecesPanne.map((piece) =>
        choix.approvisionnement === "express" ? delaiExpressHeures(pieceParRef(piece.ref)) : delaiStandardHeuresPiece(pieceParRef(piece.ref)),
      ),
    );
    pieces = piecesPanne.map((piece) => {
      const catalogue = pieceParRef(piece.ref);
      const unitaire = choix.approvisionnement === "express" ? round4(catalogue.prix_unitaire_eur * (1 + usine.couts.majoration_express_pct / 100)) : catalogue.prix_unitaire_eur;
      return { ref: piece.ref, quantite: piece.quantite, prixUnitaire: unitaire };
    });
  }
  if (choix.intervenant === "sous_traitance") attente = Math.max(attente, usine.couts.sous_traitance_delai_arrivee_h);
  const cout = chiffrer(fiche.eqId, p.panne, {
    detection: detectionPanne(p.panne),
    attente,
    reparation,
    remise: p.panne.remise,
    pieces,
    rebuts: palliatif ? 0 : rebutsCuratif(mode.id_mode),
    intervenant: choix.intervenant,
    nbTechniciens: choix.intervenant === "interne" ? choix.techniciens.length : 0,
  });
  return {
    erreur: null,
    detection: cout.detection,
    attente: cout.attente,
    reparation: cout.reparation,
    remise: cout.remise,
    pieces: cout.pieceArrivee ? pieces : [],
    rebuts: cout.reparationFaite ? (palliatif ? 0 : rebutsCuratif(mode.id_mode)) : 0,
    depuisStock: depuisStock && cout.pieceArrivee,
    cout: cout.cout,
    tronque: cout.tronque,
    horsSpecialite: hors,
    confort,
    achat,
  };
}

function choixReference(p: PartieN2): ChoixN2 {
  const panne = p.panne;
  if (!panne) throw new Error("Intervention sans panne");
  const mode = ficheMode(panne.modeId).mode;
  const verrous = obligatoiresVerrouilles(mode, p.debloques);
  const sains = TECHNICIENS_N2.filter((tech) => tech.id !== p.maladeId);
  const specialistes = sains.filter((tech) => tech.specialite === mode.specialite);
  const interne = verrous.length === 0 && sains.length > 0;
  const pool = specialistes.length > 0 ? specialistes : sains;
  const besoin = mode.mttr_actif_h >= 10 ? 2 : 1;
  const techniciens = interne ? pool.slice(0, Math.min(besoin, pool.length)).map((tech) => tech.id) : [];
  const assez = panne.pieces.every((piece) => quantiteStockN2(p, piece.ref) >= piece.quantite);
  const approvisionnement = panne.pieces.length === 0 || assez ? "stock" : "express";
  const lignes: LigneAchat[] =
    approvisionnement === "stock" ? [] : panne.pieces.map((piece) => ({ ref: piece.ref, qte: piece.quantite, delai: "express" as const }));
  return {
    nature: "curatif",
    intervenant: interne ? "interne" : "sous_traitance",
    approvisionnement,
    curatifDiffere: false,
    techniciens,
    epi: [...(mode.epi ?? [])],
    demandes: demandesPourPlafond(p.cumulPiecesEur, lignes),
  };
}

function appliquerGoulot(p: PartieN2, decision: Extract<DecisionN2, { type: "goulot" }>, journaliser: boolean): PartieN2 {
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
  const choisi = nomEquipement(decision.equipement);
  const juste = p.goulotJuste ? "C'est le goulot." : `Le goulot est ${nomEquipement(idGoulot())}, la plus faible cadence.`;
  p.recit.push({ tour: p.tour, heure: 0, texte: `Goulot désigné : ${choisi}. ${juste} Un seul essai.` });
  return p;
}

function preparerArbitrage(tour: number, choix: string | undefined): { choix: string | null; erreur: string | null } {
  const tache = tacheSemaine(tour);
  if (!tache || tache.choix.length === 0) return { choix: null, erreur: null };
  const retenu = choix && choix.length > 0 ? choix : (arbitrageReference(tour) ?? "");
  if (!choixArbitrageValide(tour, retenu)) return { choix: null, erreur: "Choisis l'arbitrage de la semaine." };
  return { choix: retenu, erreur: null };
}

function normaliserPreventif(id: string | null | undefined): string | null | undefined {
  if (id === undefined || id === null || id === "") return null;
  return estActionPreventif(id) ? id : undefined;
}

function refusPreventif(p: PartieN2, id: string): string | null {
  const action = actionPreventif(id);
  if (action.remplacement && action.modes.some((modeId) => ficheMode(modeId).mode.beta <= 1)) {
    return "Le remplacement systématique est réservé aux organes d'usure, β > 1.";
  }
  if (action.habilitation === "BR" && p.maladeId === "sofia") {
    return "Visite électrique BR : Sofia est malade. Choisis une autre action, ou aucune.";
  }
  if (action.piece) {
    if (quantiteStockN2(p, action.piece.ref) < 1) return `Pièce ${action.piece.ref} absente du magasin.`;
    if (plafondPiecesDepasse(p.cumulPiecesEur, action.piece.prix)) {
      return `Cette pièce ferait dépasser le plafond de ${formatEuros(NIVEAU_2.plafondPiecesEur)}.`;
    }
  }
  return null;
}

function appliquerPlanning(p: PartieN2, decision: Extract<DecisionN2, { type: "planning" }>, journaliser: boolean): PartieN2 {
  if (p.phase !== "planifier") {
    p.erreur = "Le planning est déjà validé.";
    return p;
  }
  const arbitrage = preparerArbitrage(p.tour, decision.arbitrage);
  if (arbitrage.erreur) {
    p.erreur = arbitrage.erreur;
    return p;
  }
  const productionPrioritaire = p.tour === 2 && arbitrage.choix === "production";
  const preventif = productionPrioritaire ? null : normaliserPreventif(decision.preventif);
  if (preventif === undefined) {
    p.erreur = "Action préventive inconnue.";
    return p;
  }
  const refus = preventif ? refusPreventif(p, preventif) : null;
  if (refus) {
    p.erreur = refus;
    return p;
  }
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
    if (ligne.delai !== "standard" && ligne.delai !== "express") {
      p.erreur = "Le délai est standard ou express.";
      return p;
    }
  }
  const bon = preparerBon(p.cumulPiecesEur, decision.commandes, decision.demandes);
  noterBesoins(p, decision.commandes);
  p.notesDepassement.push(...bon.notesDepassement);
  let acceptees = 0;
  for (const ligne of bon.lignes) {
    if (!ligne.acceptee) {
      p.recit.push({
        tour: p.tour,
        heure: p.heure,
        texte: `${ligne.ref} × ${ligne.qte} n'est pas commandé : la ligne dépasse le plafond pièces de ${formatEuros(NIVEAU_2.plafondPiecesEur)} et la demande n'est pas remplie.`,
      });
      continue;
    }
    const piece = pieceParRef(ligne.ref);
    const retard = ligne.delai === "standard" ? tirerRetard(p, piece.probabilite_retard ?? 0) : false;
    const delaiH = ligne.delai === "express" ? delaiExpressHeures(piece) : delaiStandardHeuresPiece(piece) + (retard ? retardHeures(piece) : 0);
    p.compteurCommande += 1;
    p.commandes.push({
      id: identifiant("C", p.compteurCommande),
      ref: ligne.ref,
      qte: ligne.qte,
      delai: ligne.delai,
      prixUnitaire: round4(ligne.prixPaye / ligne.qte),
      heureCommande: p.heure,
      heureArrivee: round4(p.heure + delaiH),
      livree: false,
      retard,
    });
    acceptees += 1;
    const mention = retard ? `, avec le retard de ${piece.retard_possible_semaines} sem.` : "";
    p.recit.push({
      tour: p.tour,
      heure: p.heure,
      texte: `Bon de commande : ${ligne.qte} × ${ligne.ref} (${ligne.delai === "express" ? "express" : "standard"})${mention}.`,
    });
  }
  if (acceptees > 0) {
    p.cumulPiecesEur = bon.cumulPieces;
    p.enveloppeEur = round2(p.enveloppeEur + bon.ajoutEnveloppe);
    p.passationCumulee = round2(p.passationCumulee + bon.passation);
  }
  if (journaliser) p.journal.push(structuredClone(decision));
  if (arbitrage.choix) p.variete.arbitrages.push({ tour: p.tour, choix: arbitrage.choix });
  p.variete.preventifs.push({ tour: p.tour, action: preventif });
  if (p.tour === 7 && arbitrage.choix === "lecture") p.competences.diagnosticsElec += 1;
  const tache = tacheSemaine(p.tour);
  if (tache) {
    const suite = arbitrage.choix ? ` Choix : ${arbitrage.choix}.` : "";
    p.recit.push({ tour: p.tour, heure: p.heure, texte: `${tache.titre}.${suite} Aucun point de barème.` });
  }
  if (productionPrioritaire) {
    p.recit.push({ tour: p.tour, heure: p.heure, texte: "Le créneau reste à la production : pas de préventif samedi cette semaine." });
  } else if (preventif) {
    const action = actionPreventif(preventif);
    p.recit.push({
      tour: p.tour,
      heure: p.heure,
      texte: `Préventif samedi prévu : ${action.libelle}. Main-d'œuvre ${formatEuros(mainOeuvreSamedi(action))} hors enveloppe.`,
    });
  }
  return lancerSemaine(p);
}

function appliquerQuete(p: PartieN2, decision: Extract<DecisionN2, { type: "quete" }>, journaliser: boolean): PartieN2 {
  if (p.phase !== "quete" || !p.queteCourante) {
    p.erreur = "Aucune quête en cours.";
    return p;
  }
  const outil = p.queteCourante;
  const quete = queteParId(outil);
  const reussie = queteReussie(outil, decision.reponses);
  if (reussie) {
    p.debloques.push(outil);
    p.fileQuetes = p.fileQuetes.filter((id) => id !== outil);
  }
  p.derniereQuete = { outil, reussie, bonnes: [quete.questions[0].bonne, quete.questions[1].bonne] };
  p.queteCourante = null;
  p.queteFaiteCeTour = true;
  p.recit.push({
    tour: p.tour,
    heure: p.heure,
    texte: reussie
      ? `Quête ${outil} réussie : l'outil est déverrouillé.`
      : `Quête ${outil} non réussie : l'outil reste verrouillé. Pas de malus. L'intervention interne qui l'exige est interdite.`,
  });
  if (journaliser) p.journal.push(structuredClone(decision));
  if (p.panne) {
    p.phase = "evenements";
    p.suite = "intervenir";
    return p;
  }
  return lancerSemaine(p);
}

function appliquerLire(p: PartieN2, decision: DecisionN2, journaliser: boolean): PartieN2 {
  if (p.phase !== "evenements") {
    p.erreur = "Il n'y a pas d'événements à poursuivre.";
    return p;
  }
  if (journaliser) p.journal.push(structuredClone(decision));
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

function appliquerIntervention(p: PartieN2, choix: ChoixN2, decision: DecisionN2, journaliser: boolean): PartieN2 {
  if (p.phase !== "intervenir" || !p.panne) {
    p.erreur = "Aucune intervention en cours.";
    return p;
  }
  if (p.panne.diagnostic && p.panne.diagnostic.etape !== "resolu") {
    p.erreur = "Termine le diagnostic avant d'intervenir.";
    return p;
  }
  if (p.panne.defiId && !p.panne.defiClos) {
    p.erreur = "Termine le mini-défi avant d'intervenir.";
    return p;
  }
  const panne = p.panne;
  const fiche = ficheMode(panne.modeId);
  const mode = fiche.mode;
  const palliatif = choix.nature === "palliatif";
  if (!epiComplet(mode, choix.epi)) {
    p.erreur = "EPI incomplets ou inadaptés à ce mode. L'intervention reste bloquée, sans malus.";
    return p;
  }
  const verrous = obligatoiresVerrouilles(mode, p.debloques);
  if (choix.intervenant === "interne" && verrous.length > 0) {
    p.erreur = `Outil verrouillé (${verrous.join(", ")}). Intervention interne interdite.`;
    return p;
  }
  if (choix.intervenant === "interne" && (choix.techniciens.length === 0 || choix.techniciens.some((id) => id === p.maladeId))) {
    p.erreur = "L'équipe interne n'est pas disponible.";
    return p;
  }
  const hors = choix.intervenant === "interne" && horsSpecialite(mode, choix.techniciens);
  const confort = choix.intervenant === "interne" && confortManquant(mode, p.debloques);
  const base = palliatif ? regleDepannage(mode).duree_reparation_active_h : panne.reparation;
  const reparation = reparationMajoree(base, hors, confort, palliatif);
  const piecesPanne = palliatif ? [] : panne.pieces;
  let attente = piecesPanne.length === 0 ? 0 : 0.25;
  let pieces: PieceFacturee[] = [];
  let depuisStock = false;
  if (piecesPanne.length > 0 && choix.approvisionnement === "stock") {
    for (const piece of piecesPanne) {
      if (quantiteStockN2(p, piece.ref) < piece.quantite) {
        p.erreur = `Stock insuffisant pour ${piece.ref}.`;
        return p;
      }
    }
    depuisStock = true;
    attente = 0.25;
  } else if (piecesPanne.length > 0) {
    const delaiAchat: "standard" | "express" = choix.approvisionnement === "express" ? "express" : "standard";
    const lignes = piecesPanne.map((piece) => ({ ref: piece.ref, qte: piece.quantite, delai: delaiAchat }));
    const bon = preparerBon(p.cumulPiecesEur, lignes, choix.demandes);
    if (bon.lignes.some((ligne) => !ligne.acceptee)) {
      p.notesDepassement.push(...bon.notesDepassement);
      p.erreur = "La demande de dépassement n'est pas remplie : la pièce n'est pas commandée.";
      return p;
    }
    p.notesDepassement.push(...bon.notesDepassement);
    p.cumulPiecesEur = bon.cumulPieces;
    p.enveloppeEur = round2(p.enveloppeEur + bon.ajoutEnveloppe);
    p.passationCumulee = round2(p.passationCumulee + bon.passation);
    attente = 0;
    for (const piece of piecesPanne) {
      const catalogue = pieceParRef(piece.ref);
      const retard = choix.approvisionnement === "standard" && tirerRetard(p, catalogue.probabilite_retard ?? 0);
      const delai =
        choix.approvisionnement === "express" ? delaiExpressHeures(catalogue) : delaiStandardHeuresPiece(catalogue) + (retard ? retardHeures(catalogue) : 0);
      attente = Math.max(attente, delai);
      const unitaire =
        choix.approvisionnement === "express"
          ? round4(catalogue.prix_unitaire_eur * (1 + usine.couts.majoration_express_pct / 100))
          : catalogue.prix_unitaire_eur;
      pieces.push({ ref: piece.ref, quantite: piece.quantite, prixUnitaire: unitaire });
      if (retard) {
        p.recit.push({ tour: p.tour, heure: p.heure, texte: `Retard fournisseur sur ${piece.ref} : +${catalogue.retard_possible_semaines} sem.` });
      }
    }
  }
  if (choix.intervenant === "sous_traitance") attente = Math.max(attente, usine.couts.sous_traitance_delai_arrivee_h);
  if (depuisStock) {
    pieces = piecesPanne.map((piece) => ({ ref: piece.ref, quantite: piece.quantite, prixUnitaire: prixMoyen(p, piece.ref, piece.quantite) }));
  }
  const chiffre = chiffrer(fiche.eqId, panne, {
    detection: detectionPanne(panne),
    attente,
    reparation,
    remise: panne.remise,
    pieces,
    rebuts: palliatif ? 0 : rebutsCuratif(mode.id_mode),
    intervenant: choix.intervenant,
    nbTechniciens: choix.intervenant === "interne" ? choix.techniciens.length : 0,
  });
  if (choix.intervenant === "sous_traitance") {
    p.sousTraitanceCumulee = round2(p.sousTraitanceCumulee + chiffre.cout.coutSousTraitance);
    p.enveloppeEur = round2(p.enveloppeEur + chiffre.cout.coutSousTraitance);
  }
  pousserEvenement(p, {
    eqId: fiche.eqId,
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
  // L'arrêt coupé par la fin de campagne occupe tout le temps d'ouverture
  // restant. Le TA comptabilisé est arrondi au dix-millième d'heure : la
  // somme peut retomber un peu avant l'horizon. Reprendre la marche dans
  // cet écart rouvre le mode quand la réparation n'a pas abouti, et l'arrêt
  // suivant, réduit à zéro par le même arrondi, se redéclenche sans fin.
  const horizon = NIVEAU_2.nbTours * heuresParSemaine();
  const finArret = panne.heure + chiffre.cout.ta;
  p.indisponibleJusqua = chiffre.tronque ? Math.max(finArret, horizon) : finArret;
  p.panne = null;
  if (palliatif) {
    const regle = regleDepannage(mode);
    if (!p.suspendus.includes(mode.id_mode)) p.suspendus.push(mode.id_mode);
    if (!chiffre.tronque) poserReapparition(p, mode.id_mode, round4((p.indisponibleJusqua ?? panne.heure) + regle.reapparition_apres_h));
    if (choix.curatifDiffere && regle.annule_par_curatif_differe && !p.differes.some((differe) => differe.modeId === mode.id_mode)) {
      p.differes.push({ modeId: mode.id_mode, rep: panne.reparation, rem: panne.remise, pieces: panne.pieces });
    }
  } else if (chiffre.reparationFaite) {
    solderMode(p, mode.id_mode);
    appliquerEffetCuratif(p, mode);
  }
  if (journaliser) p.journal.push(structuredClone(decision));
  return simuler(p);
}

function appliquerSaisie(p: PartieN2, decision: Extract<DecisionN2, { type: "saisie" }>, journaliser: boolean): PartieN2 {
  if (p.phase !== "bilan" || !p.bilan) {
    p.erreur = "Le bilan n'est pas ouvert.";
    return p;
  }
  let traite = false;
  for (const champ of p.bilan.champs) {
    if (champ.resolu || !(champ.id in decision.valeurs)) continue;
    traite = true;
    const resultat = evaluerCalcul(champ.id, decision.valeurs[champ.id] ?? "", contexteIndicateur(p.bilan.photo, champ.id, champ.attendu));
    champ.valeurSaisie = resultat.valeur;
    if (resultat.ok) {
      champ.resolu = true;
      champ.correctionAffichee = false;
      champ.dernierMessage = resultat.indice;
    } else {
      champ.essais += 1;
      if (champ.essais >= 2) {
        champ.resolu = true;
        champ.correctionAffichee = true;
        champ.dernierMessage = resultat.correction;
      } else champ.dernierMessage = resultat.indice;
    }
  }
  const reponses = decision.qcm ?? {};
  for (const question of p.bilan.qcm ?? []) {
    if (question.resolu || !(question.id in reponses)) continue;
    traite = true;
    const choix = reponses[question.id] ?? "";
    question.reponseSaisie = choix || null;
    if (choix === question.reponse) {
      question.resolu = true;
      question.correctionAffichee = false;
      question.dernierMessage = "Juste.";
    } else {
      question.essais += 1;
      if (question.essais >= 2) {
        question.resolu = true;
        question.correctionAffichee = true;
        question.dernierMessage = correctionQcm(question);
      } else question.dernierMessage = "Ce n'est pas la bonne lecture. Compare les chiffres affichés.";
    }
  }
  if (!traite) {
    p.erreur = "Réponds aux indicateurs et aux questions de lecture encore ouverts.";
    return p;
  }
  if (journaliser) p.journal.push(structuredClone(decision));
  return p;
}

function appliquerFormation(p: PartieN2, decision: Extract<DecisionN2, { type: "formation" }>, journaliser: boolean): PartieN2 {
  if (!estIdFormation(decision.id) || (decision.issue !== "badge" && decision.issue !== "reportee")) {
    p.erreur = "Formation inconnue.";
    return p;
  }
  const formation = formationParId(decision.id);
  p.formations =
    decision.issue === "badge"
      ? noterFormationProposee(obtenirBadge(p.formations, decision.id), decision.id, p.tour)
      : noterFormationProposee(reporterFormation(p.formations, decision.id), decision.id, p.tour);
  if (p.bilan) {
    p.bilan = { ...p.bilan, champs: appliquerBadgesAuxChamps(p.bilan.champs, p.formations.badges, p.preuves.faites) };
  }
  if (journaliser) p.journal.push(structuredClone(decision));
  const texte =
    decision.issue === "badge"
      ? `Formation ${formation.id} terminée : badge ${formation.badge}.`
      : `Formation ${formation.id} reportée au prochain bilan.`;
  p.recit.push({ tour: p.tour, heure: p.heure, texte });
  return p;
}

function appliquerTourSuivant(p: PartieN2, decision: DecisionN2, journaliser: boolean): PartieN2 {
  if (p.phase !== "bilan" || !p.bilan) {
    p.erreur = "Termine le bilan avant de continuer.";
    return p;
  }
  if (bilanIncomplet(p.bilan)) {
    p.erreur = "Les indicateurs et les questions de lecture ne sont pas encore tous traités.";
    return p;
  }
  if (journaliser) p.journal.push(structuredClone(decision));
  p.preuves = { faites: preuvesApresCloture(p.preuves.faites, p.formations.badges, p.bilan.photo, p.bilan.tour) };
  p.bilansClos.push(p.bilan);
  p.bilan = null;
  if (p.tour >= NIVEAU_2.nbTours) {
    p.phase = "termine";
    p.suite = null;
    return p;
  }
  p.tour += 1;
  p.semaineDebut += heuresParSemaine();
  p.heure = p.semaineDebut;
  p.cloturee = false;
  p.phase = "planifier";
  p.suite = null;
  p.queteFaiteCeTour = false;
  p.evenementsSemaineTires = false;
  p.maladeId = null;
  p.coupureAPoser = false;
  return p;
}

function lancerSemaine(p: PartieN2): PartieN2 {
  if (!p.queteFaiteCeTour && p.fileQuetes.length > 0) {
    p.queteCourante = p.fileQuetes.shift() ?? null;
    if (p.queteCourante) {
      p.phase = "quete";
      p.suite = null;
      return p;
    }
  }
  return simuler(p);
}

function simuler(p: PartieN2): PartieN2 {
  if (p.cloturee) {
    p.phase = "evenements";
    p.suite = "bilan";
    return p;
  }
  assurerEvenements(p);
  const fin = p.semaineDebut + heuresParSemaine();
  let garde = 0;
  while (p.heure < fin - EPS && garde++ < 20000) {
    livrer(p);
    poserCoupureSiLibre(p);
    if (p.panne) {
      p.phase = "evenements";
      p.suite = "intervenir";
      return p;
    }
    const enArret = p.indisponibleJusqua !== null && p.heure < p.indisponibleJusqua - EPS;
    const incident = incidentImminent(p);
    if (!enArret && incident.delai <= EPS) {
      if (ouvrirIncident(p, incident)) return p;
      p.phase = "evenements";
      p.suite = "intervenir";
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
        if (ouvrirIncident(p, incident)) return p;
        p.phase = "evenements";
        p.suite = "intervenir";
        return p;
      }
      avancerMarche(p, Math.max(0, dtCible));
    } else p.heure = cible;
    livrer(p);
    if (p.indisponibleJusqua !== null && p.heure >= p.indisponibleJusqua - EPS) {
      p.indisponibleJusqua = null;
      p.dernierRedemarrage = p.heure;
      p.recit.push({ tour: p.tour, heure: p.heure, texte: `${quand(p.heure)} — remise en service, la ligne repart.` });
      poserCoupureSiLibre(p);
    }
    if (p.heure >= fin - EPS) break;
  }
  if (garde >= 20000) throw new Error("Simulation niveau 2 bloquée");
  p.heure = fin;
  if (p.coupureAPoser) {
    p.coupureAPoser = false;
    p.recit.push({ tour: p.tour, heure: null, texte: "La coupure électrique n'a pas trouvé d'heure de marche restante cette semaine." });
  }
  cloturerSamedi(p);
  p.phase = "evenements";
  p.suite = "bilan";
  return p;
}

function assurerEvenements(p: PartieN2): void {
  if (p.evenementsSemaineTires) return;
  p.evenementsSemaineTires = true;
  const e01 = evenementSpecial("E01");
  const e02 = evenementSpecial("E02");
  if (e01 && e01.niveaux.includes(2) && (e01.max_par_partie === null || p.e01Compte < e01.max_par_partie)) {
    const tirage = suivant(p.rngEvenements);
    p.rngEvenements = tirage.state;
    if (tirage.value < e01.probabilite) {
      p.coupureAPoser = true;
      p.e01Compte += 1;
    }
  }
  if (e02 && e02.niveaux.includes(2)) {
    const tirage = suivant(p.rngEvenements);
    p.rngEvenements = tirage.state;
    if (tirage.value < e02.probabilite) {
      const qui = suivant(p.rngEvenements);
      p.rngEvenements = qui.state;
      const index = Math.min(TECHNICIENS_N2.length - 1, Math.floor(qui.value * TECHNICIENS_N2.length));
      p.maladeId = TECHNICIENS_N2[index]?.id ?? null;
      if (p.maladeId) {
        p.recit.push({
          tour: p.tour,
          heure: p.heure,
          texte: `${technicienParId(p.maladeId).prenom} est malade cette semaine. Ses interventions sont à réaffecter ou à sous-traiter.`,
        });
      }
    }
  }
}

function poserCoupureSiLibre(p: PartieN2): void {
  if (!p.coupureAPoser || p.panne) return;
  if (p.indisponibleJusqua !== null && p.heure < p.indisponibleJusqua - EPS) return;
  const fin = p.semaineDebut + heuresParSemaine();
  const reste = fin - p.heure;
  if (reste <= EPS) return;
  const e01 = evenementSpecial("E01");
  const dureeVoulue = nombreParam(e01, "duree_arret_ligne_h", 1);
  const rebuts = nombreParam(e01, "nb_rebuts_bouteilles", 0);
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
    id_evenement: identifiant("E01", p.e01Compte),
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
  p.recit.push({
    tour: p.tour,
    heure: p.heure,
    texte: `${quand(p.heure)} — coupure électrique : ligne arrêtée ${formatHeuresCourt(duree)}. Cet arrêt n'entre ni dans N ni dans ΣTA. Il réduit le temps de fonctionnement.`,
  });
}

function ouvrirIncident(p: PartieN2, incident: Incident): boolean {
  if (incident.rechute) p.reapparitions = p.reapparitions.filter((item) => item.modeId !== incident.modeId);
  ouvrirPanne(p, incident.modeId, incident.rechute);
  const manquants = outilsQueteManquants(p, incident.modeId);
  for (const id of manquants) {
    if (!p.fileQuetes.includes(id) && p.queteCourante !== id) p.fileQuetes.push(id);
  }
  if (!p.queteFaiteCeTour && p.fileQuetes.length > 0) {
    p.queteCourante = p.fileQuetes.shift() ?? null;
    if (p.queteCourante) {
      p.phase = "quete";
      p.suite = "intervenir";
      return true;
    }
  }
  return false;
}

function outilsQueteManquants(p: PartieN2, modeId: string): string[] {
  const mode = ficheMode(modeId).mode;
  const requis = new Set((mode.outillage_requis ?? []).map((outil) => outil.id_outil));
  const ordre = ORDRE_QUETE_MODE[modeId] ?? [...requis];
  const ids: string[] = [];
  for (const id of ordre) {
    if (OUTILS_QUETE.has(id) && requis.has(id) && !p.debloques.includes(id)) ids.push(id);
  }
  for (const id of requis) {
    if (OUTILS_QUETE.has(id) && !p.debloques.includes(id) && !ids.includes(id)) ids.push(id);
  }
  return ids;
}

interface Incident {
  delai: number;
  modeId: string;
  rechute: boolean;
}

function incidentImminent(p: PartieN2): Incident {
  let delai = Number.POSITIVE_INFINITY;
  let modeId = "";
  let rechute = false;
  for (const { mode } of tousLesModes()) {
    if (p.suspendus.includes(mode.id_mode)) continue;
    const d = (p.prochainAge[mode.id_mode] ?? 0) - (p.age[mode.id_mode] ?? 0);
    if (d < delai) {
      delai = d;
      modeId = mode.id_mode;
      rechute = false;
    }
  }
  for (const reapparition of p.reapparitions) {
    const d = reapparition.heure - p.heure;
    if (d < delai + EPS) {
      delai = d;
      modeId = reapparition.modeId;
      rechute = true;
    }
  }
  return { delai, modeId, rechute };
}

function ouvrirPanne(p: PartieN2, modeId: string, rechute: boolean): void {
  const fiche = ficheMode(modeId);
  const tirage = tirageDureesCuratives(p.rng, fiche.mode);
  p.rng = tirage.state;
  const consommation = tirerConsommation(p.rngPieces, fiche.mode.consommation_corrective);
  p.rngPieces = consommation.state;
  const pieces =
    consommation.pieces ??
    (fiche.mode.pieces_corrective[0] ? [{ ref: fiche.mode.pieces_corrective[0], quantite: 1 }] : []);
  p.panne = {
    modeId,
    eqId: fiche.eqId,
    heure: p.heure,
    detection: tirage.detection,
    reparation: tirage.reparation,
    remise: tirage.remise,
    rechute,
    tbfPrecedent: round4(Math.max(0, p.heure - p.dernierRedemarrage)),
    pieces,
    diagnostic: diagnosticActif(p.tour, modeId) ? etatDiagnosticInitial() : null,
    defiId: defiPropose(modeId, p.competences.defis),
    defiClos: false,
    defiEssais: 0,
    defiMessage: null,
  };
  if (!p.panne.defiId) p.panne.defiClos = true;
  const visible = p.panne.diagnostic
    ? `${quand(p.heure)} — panne sur ${nomCourt(fiche.eqId)}. Les symptômes sont à identifier avant d'intervenir. La ligne s'arrête.`
    : rechute
      ? `${quand(p.heure)} — la panne revient (${fiche.mode.designation}). La ligne s'arrête.`
      : `${quand(p.heure)} — ${fiche.eqId} · ${fiche.mode.designation}. La ligne s'arrête.`;
  p.recit.push({ tour: p.tour, heure: p.heure, texte: visible });
}

function realiserPreventifChoisi(p: PartieN2): void {
  const ligne = p.variete.preventifs.find((item) => item.tour === p.tour);
  if (!ligne?.action) return;
  const refus = refusPreventif(p, ligne.action);
  if (refus) {
    p.recit.push({ tour: p.tour, heure: null, texte: `Samedi — préventif non fait : ${refus}` });
    return;
  }
  const action = actionPreventif(ligne.action);
  const techId = action.habilitation === "BR" ? "sofia" : p.maladeId === "lucas" ? "wissam" : action.technicien;
  let prix = 0;
  if (action.piece) {
    const pieces = consommer(p, action.piece.ref, 1);
    prix = round2((pieces[0]?.quantite ?? 1) * (pieces[0]?.prixUnitaire ?? action.piece.prix));
    p.cumulPiecesEur = round2(p.cumulPiecesEur + prix);
    p.enveloppeEur = round2(p.enveloppeEur + prix);
  }
  const mo = mainOeuvreSamedi(action);
  p.variete.moSamediEur = round2(p.variete.moSamediEur + mo);
  for (const modeId of action.modes) {
    const fiche = ficheMode(modeId);
    if (action.remplacement) {
      p.age[modeId] = 0;
      const tirage =
        fiche.mode.effet_correctif === "reparation_minimale"
          ? tirageReparationMinimale(p.rng, fiche.mode, 0)
          : tirageRenouvellement(p.rng, fiche.mode);
      p.rng = tirage.state;
      p.prochainAge[modeId] = tirage.age;
    } else {
      p.age[modeId] = round4(Math.max(0, (p.age[modeId] ?? 0) - action.reductionAgeH));
    }
  }
  const premier = ficheMode(action.modes[0] ?? "FAR-M2");
  p.compteurEvenement += 1;
  p.evenements.push({
    id_evenement: identifiant("PA", p.compteurEvenement),
    id_equipement: premier.eqId,
    id_sous_ensemble: premier.mode.id_sous_ensemble,
    id_mode_defaillance: action.modes.join("+"),
    description: action.libelle,
    type_maintenance: action.remplacement ? "preventive_systematique" : "preventive_visite",
    action: action.remplacement ? "remplacement" : "visite",
    reparation_provisoire: false,
    hors_temps_ouverture: true,
    debut_arret_h_ouverture: null,
    duree_detection_h: 0,
    duree_attente_logistique_h: 0,
    duree_reparation_active_h: action.heures,
    duree_remise_en_service_h: 0,
    duree_arret_totale_h: action.heures,
    nb_techniciens: 1,
    intervenant: "interne",
    cout_pieces_eur: prix,
    cout_main_oeuvre_eur: mo,
    cout_sous_traitance_eur: 0,
    cout_direct_eur: prix,
    cout_indirect_eur: 0,
    cout_total_eur: prix,
    cout_arret_production_eur: 0,
    nb_rebuts_bouteilles: 0,
    cout_rebuts_eur: 0,
    tour: p.tour,
    rechute: false,
  });
  p.recit.push({
    tour: p.tour,
    heure: null,
    texte: `Samedi — ${action.libelle}, ${technicienParId(techId).prenom}. Pièces ${formatEuros(prix)} dans l'enveloppe. Main-d'œuvre ${formatEuros(mo)} hors enveloppe.`,
  });
}

function cloturerSamedi(p: PartieN2): void {
  if (p.cloturee) return;
  realiserPreventifChoisi(p);
  const politique = politiqueRemM1();
  const fiche = ficheMode("REM-M1");
  const kit = fiche.mode.pieces_preventive[0];
  if (p.tour % politique.periode_semaines === 0 && kit) {
    if (quantiteStockN2(p, kit) >= 1) {
      solderMode(p, "REM-M1");
      const pieces = consommer(p, kit, 1);
      p.age[fiche.mode.id_mode] = 0;
      const tirage = tirageReparationMinimale(p.rng, fiche.mode, 0);
      p.rng = tirage.state;
      p.prochainAge[fiche.mode.id_mode] = tirage.age;
      const prixKit = pieces[0] ? round2(pieces[0].quantite * pieces[0].prixUnitaire) : 0;
      pousserForfait(p, fiche, pieces, prixKit, politique.cout_eur);
    } else {
      p.recit.push({ tour: p.tour, heure: null, texte: "Samedi — préventif des joints impossible : le kit complet n'est pas en stock." });
    }
  }
  const differes = [...p.differes];
  p.differes = [];
  for (const differe of differes) {
    const modeFiche = ficheMode(differe.modeId);
    const manque = differe.pieces.some((piece) => quantiteStockN2(p, piece.ref) < piece.quantite);
    if (manque) {
      p.recit.push({
        tour: p.tour,
        heure: null,
        texte: `Samedi — curatif différé de ${modeFiche.mode.designation} annulé : la pièce manque. La panne peut revenir.`,
      });
      continue;
    }
    const tech = technicienSamedi(p, modeFiche.mode);
    const pieces = differe.pieces.flatMap((piece) => consommer(p, piece.ref, piece.quantite));
    const hors = tech ? horsSpecialite(modeFiche.mode, [tech]) : false;
    const confort = confortManquant(modeFiche.mode, p.debloques);
    const reparation = reparationMajoree(differe.rep, hors, confort, false);
    const cout = calculerCout({
      idEquipement: modeFiche.eqId,
      detection: 0,
      attente: 0,
      reparation,
      remise: differe.rem,
      nbTechniciens: 1,
      intervenant: "interne",
      horsOuverture: true,
      pieces,
      rebuts: 0,
    });
    solderMode(p, differe.modeId);
    appliquerEffetCuratif(p, modeFiche.mode);
    pousserEvenement(p, {
      eqId: modeFiche.eqId,
      mode: modeFiche.mode,
      type: "corrective_differee",
      action: differe.pieces.length === 0 ? "reglage" : "remplacement",
      provisoire: false,
      hors: true,
      debut: null,
      detection: 0,
      attente: 0,
      reparation,
      remise: differe.rem,
      intervenant: "interne",
      nbTechniciens: 1,
      pieces,
      rebuts: 0,
      cout,
      rechute: false,
    });
  }
  const valeur = round2(p.stock.reduce((somme, lot) => somme + lot.qte * lot.prixUnitaire, 0));
  const possession = round2(valeur * tauxPossessionSemaine());
  p.possessionCumulee = round2(p.possessionCumulee + possession);
  p.cloturee = true;
  p.recit.push({
    tour: p.tour,
    heure: null,
    texte: `Possession du stock cette semaine : ${formatEuros(possession)}. Elle est affichée, elle n'entre pas dans les ${formatEuros(NIVEAU_2.budgetGlobalEur)}.`,
  });
}

function technicienSamedi(p: PartieN2, mode: ModeDefaillance): string | null {
  const sains = TECHNICIENS_N2.filter((tech) => tech.id !== p.maladeId);
  const specialiste = sains.find((tech) => tech.specialite === mode.specialite);
  return (specialiste ?? sains[0])?.id ?? null;
}

function appliquerEffetCuratif(p: PartieN2, mode: ModeDefaillance): void {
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

export function champsPhoto(photo: PhotoLigne): ChampCalcul[] {
  const champs: ChampCalcul[] = [];
  for (const id of ORDRE_LIGNE) {
    const ind = photo.parMachine[id];
    if (!ind) continue;
    const nom = nomCourt(id);
    if (ind.N > 0 && ind.Ai !== null) champs.push(nouveauChampCalcul(`ai-${id}`, `Ai ${nom} (%)`, ind.Ai));
    champs.push(nouveauChampCalcul(`ao-${id}`, `Ao ${nom} (%)`, ind.Ao));
  }
  champs.push(nouveauChampCalcul("aligne", "A_ligne (%)", photo.aLigne));
  champs.push(nouveauChampCalcul("do", "Do (%)", photo.do));
  champs.push(nouveauChampCalcul("tp", "Tp (%)", photo.tp));
  champs.push(nouveauChampCalcul("tq", "Tq (%)", photo.tq));
  champs.push(nouveauChampCalcul("trs", "TRS (%)", photo.trs));
  champs.push(nouveauChampCalcul("cout-arret", "Coût d'arrêt (€)", round2(photo.coutArret)));
  return champs;
}

function creerBilan(p: PartieN2): BilanN2 {
  const tr = p.tour * heuresParSemaine();
  const photo = photoLigne(p.evenements, tr);
  const champs = appliquerBadgesAuxChamps(champsPhoto(photo), p.formations.badges, p.preuves.faites);
  const qcm = genererQcmLecture({
    photo,
    evenements: p.evenements,
    preuvesFaites: p.preuves.faites,
    badges: p.formations.badges,
    tour: p.tour,
  });
  return { tour: p.tour, tr, photo, champs, qcm };
}

function bilanIncomplet(bilan: BilanN2): boolean {
  return bilan.champs.some((champ) => !champ.resolu) || (bilan.qcm ?? []).some((question) => !question.resolu);
}

/** Une sauvegarde d'avant les badges reste lisible. Les badges déjà écrits sont conservés. */
/**
 * Questions des 18 points : preuves saisies, QCM de lecture, et au tour 8 les champs
 * encore remplis par le jeu (badge absent, crédit 0).
 * Un champ GMAO auto est ignoré : la preuve de sa famille est déjà dans un bilan précédent.
 * justesse = somme des crédits / nombre de questions. pointsCalculs = 18 × justesse.
 * Crédit d'une preuve ou d'un QCM : 1 au premier essai juste, 0,5 au second, 0 si la correction est affichée.
 */
export function creditsIndicateurs(bilans: readonly BilanN2[]): { credit: number }[] {
  const notes: { credit: number }[] = [];
  for (const bilan of bilans) {
    const dernierTour = bilan.tour >= NIVEAU_2.nbTours;
    for (const champ of bilan.champs) {
      if (champ.gmaoAuto) continue;
      if (!champ.rempliParLeJeu) notes.push({ credit: creditCalcul(champ) });
      else if (dernierTour) notes.push({ credit: 0 });
    }
    for (const question of bilan.qcm ?? []) notes.push({ credit: creditQcm(question) });
  }
  return notes;
}

export function restaurerPartieN2(lu: PartieN2): PartieN2 {
  const formations = formationsValides(lu.formations)
    ? { ...lu.formations, tourSuivi: typeof lu.formations.tourSuivi === "number" ? lu.formations.tourSuivi : 0 }
    : etatFormationsInitial();
  const preuves = preuvesValides(lu.preuves) ? { faites: [...lu.preuves.faites] } : { faites: [] };
  const p: PartieN2 = { ...lu, formations, preuves };
  if (p.bilan) {
    p.bilan = {
      ...p.bilan,
      qcm: (p.bilan.qcm ?? []).flatMap(qcmCharge),
      champs: appliquerBadgesAuxChamps(p.bilan.champs.map(champCharge), formations.badges, preuves.faites),
    };
  }
  p.bilansClos = (p.bilansClos ?? []).map((bilan) => ({
    ...bilan,
    qcm: (bilan.qcm ?? []).flatMap(qcmCharge),
    champs: bilan.champs.map(champCharge),
  }));
  if (p.panne) p.panne = normaliserPanne(p.panne);
  p.competences = competencesValides(p.competences) ? { ...p.competences, defis: [...p.competences.defis] } : competencesInitiales();
  p.variete = varieteValide(p.variete) ? {
    arbitrages: p.variete.arbitrages.map((ligne) => ({ ...ligne })),
    preventifs: p.variete.preventifs.map((ligne) => ({ ...ligne })),
    moSamediEur: p.variete.moSamediEur,
  } : varieteInitiale();
  return p;
}

function normaliserPanne(panne: PanneN2): PanneN2 {
  const brut = typeof panne.defiId === "string" ? panne.defiId : null;
  const defiId = brut && MINI_DEFIS.some((item) => item.id === brut) ? brut : null;
  return {
    ...panne,
    diagnostic: normaliserDiagnostic(panne.diagnostic),
    defiId,
    defiClos: panne.defiClos === true || defiId === null,
    defiEssais: typeof panne.defiEssais === "number" ? panne.defiEssais : 0,
    defiMessage: typeof panne.defiMessage === "string" ? panne.defiMessage : null,
  };
}

function normaliserDiagnostic(diagnostic: EtatDiagnostic | null | undefined): EtatDiagnostic | null {
  if (!diagnostic || (diagnostic.etape !== "famille" && diagnostic.etape !== "mode" && diagnostic.etape !== "resolu")) return null;
  return {
    etape: diagnostic.etape,
    essaisFamille: typeof diagnostic.essaisFamille === "number" ? diagnostic.essaisFamille : 0,
    essaisMode: typeof diagnostic.essaisMode === "number" ? diagnostic.essaisMode : 0,
    erreur: diagnostic.erreur === true,
    message: typeof diagnostic.message === "string" ? diagnostic.message : null,
  };
}

function detectionPanne(panne: PanneN2): number {
  return round4(panne.detection + supplementDiagnostic(panne.diagnostic));
}

function appliquerDiagnostic(p: PartieN2, decision: Extract<DecisionN2, { type: "diagnostic" }>, journaliser: boolean): PartieN2 {
  if (p.phase !== "intervenir" || !p.panne?.diagnostic || p.panne.diagnostic.etape === "resolu") {
    p.erreur = "Aucun diagnostic en cours.";
    return p;
  }
  const diagnostic = p.panne.diagnostic;
  const fiche = ficheDiagnostic(p.panne.modeId);
  if (diagnostic.etape === "famille") {
    if (decision.famille !== "mecanique" && decision.famille !== "electrique") {
      p.erreur = "Choisis la famille : mécanique ou électricité.";
      return p;
    }
    if (decision.famille === fiche.famille) {
      diagnostic.etape = "mode";
      diagnostic.message = "Famille juste.";
    } else {
      diagnostic.essaisFamille += 1;
      diagnostic.erreur = true;
      diagnostic.message = fiche.indiceFamille;
      if (diagnostic.essaisFamille >= 2) {
        diagnostic.etape = "mode";
        diagnostic.message = `${fiche.indiceFamille} Famille retenue : ${libelleFamille(fiche.famille)}.`;
      }
    }
  } else if (typeof decision.mode !== "string" || decision.mode === "") {
    p.erreur = "Choisis le mode de défaillance.";
    return p;
  } else if (decision.mode === p.panne.modeId) {
    const juste = !diagnostic.erreur;
    diagnostic.etape = "resolu";
    diagnostic.message = diagnostic.erreur
      ? `Mode juste. +${formatHeures(PENALITE_DIAGNOSTIC_H)} de détection : le temps d'arrêt et le MDT augmentent, pas la réparation active. La note ne change pas.`
      : "Diagnostic juste du premier coup. Aucun temps ajouté.";
    if (juste) {
      if (fiche.famille === "electrique") p.competences.diagnosticsElec += 1;
      else p.competences.diagnosticsMeca += 1;
    }
  } else {
    diagnostic.essaisMode += 1;
    diagnostic.erreur = true;
    diagnostic.message = fiche.indiceMode;
    if (diagnostic.essaisMode >= 2) {
      diagnostic.etape = "resolu";
      diagnostic.message = `${fiche.indiceMode} Mode retenu : ${designationMode(p.panne.modeId)}. +${formatHeures(PENALITE_DIAGNOSTIC_H)} de détection, sans changer la réparation active ni la note.`;
    }
  }
  if (journaliser) p.journal.push(structuredClone(decision));
  return p;
}

function appliquerMiniDefi(p: PartieN2, decision: Extract<DecisionN2, { type: "mini-defi" }>, journaliser: boolean): PartieN2 {
  if (p.phase !== "intervenir" || !p.panne?.defiId || p.panne.defiClos) {
    p.erreur = "Aucun mini-défi en cours.";
    return p;
  }
  if (p.panne.diagnostic && p.panne.diagnostic.etape !== "resolu") {
    p.erreur = "Termine le diagnostic avant le mini-défi.";
    return p;
  }
  const defi = defiParId(p.panne.defiId);
  if (decision.reponse === defi.reponse) {
    if (!p.competences.defis.includes(defi.id)) p.competences.defis.push(defi.id);
    p.panne.defiClos = true;
    p.panne.defiMessage = "Mini-défi réussi. La jauge avance. La note et les durées ne changent pas.";
  } else {
    p.panne.defiEssais += 1;
    if (p.panne.defiEssais >= 2) {
      p.panne.defiClos = true;
      p.panne.defiMessage = defi.correction;
    } else {
      p.panne.defiMessage = defi.indice;
    }
  }
  if (journaliser) p.journal.push(structuredClone(decision));
  return p;
}

function champCharge(champ: ChampCalcul): ChampCalcul {
  return { ...champ, rempliParLeJeu: champ.rempliParLeJeu === true, gmaoAuto: champ.gmaoAuto === true };
}

function preuvesValides(etat: EtatPreuves | undefined): etat is EtatPreuves {
  return !!etat && Array.isArray(etat.faites) && etat.faites.every((id) => estClePreuve(id));
}

function qcmCharge(qcm: QcmLecture): QcmLecture[] {
  if (!qcm || typeof qcm.id !== "string" || typeof qcm.enonce !== "string" || !Array.isArray(qcm.choix) || typeof qcm.reponse !== "string") {
    return [];
  }
  if (!estClePreuve(qcm.famille)) return [];
  return [{
    id: qcm.id,
    famille: qcm.famille,
    enonce: qcm.enonce,
    choix: qcm.choix.filter((choix) => choix && typeof choix.id === "string" && typeof choix.texte === "string"),
    reponse: qcm.reponse,
    essais: typeof qcm.essais === "number" ? qcm.essais : 0,
    resolu: qcm.resolu === true,
    correctionAffichee: qcm.correctionAffichee === true,
    reponseSaisie: typeof qcm.reponseSaisie === "string" ? qcm.reponseSaisie : null,
    dernierMessage: typeof qcm.dernierMessage === "string" ? qcm.dernierMessage : null,
  }];
}

function formationsValides(etat: EtatFormations | undefined): etat is EtatFormations {
  if (!etat || !Array.isArray(etat.badges) || !Array.isArray(etat.reportees) || !Array.isArray(etat.proposeesCeTour)) return false;
  return [...etat.badges, ...etat.reportees, ...etat.proposeesCeTour].every((id) => estIdFormation(id));
}

export function contexteIndicateur(photo: PhotoLigne, id: string, attendu: number): ContexteCalcul {
  if (id.startsWith("ai-") || id.startsWith("ao-")) {
    const eq = id.slice(3);
    const ind = photo.parMachine[eq];
    return { attendu, ao: ind?.Ao, ai: ind?.Ai ?? undefined };
  }
  if (id === "aligne") return { attendu, produitDisponibilites: photo.produitAo };
  if (id === "trs") return { attendu, moyenneTaux: photo.moyenneTaux };
  if (id === "cout-arret") {
    return {
      attendu,
      heuresArret: photo.heuresArretLigne,
      tauxHoraire: usine.couts.penalite_arret_goulot_eur_par_h,
      rebutsEur: photo.rebutsEur,
    };
  }
  return { attendu };
}

function noterBesoins(p: PartieN2, commandes: readonly LigneAchat[]): void {
  const utiles = commandes.filter((ligne) => ligne.qte > 0);
  const prises = new Set<number>();
  for (const besoin of besoinsStock(p)) {
    const index = utiles.findIndex((ligne, i) => !prises.has(i) && ligne.ref === besoin.ref && ligne.qte === besoin.qte);
    if (index >= 0) {
      prises.add(index);
      p.notesBon.push({ credit: 1 });
    } else p.notesBon.push({ credit: 0 });
  }
}

function avancerMarche(p: PartieN2, dt: number): void {
  if (dt <= 0) return;
  p.heure += dt;
  for (const { mode } of tousLesModes()) p.age[mode.id_mode] = (p.age[mode.id_mode] ?? 0) + dt;
}

function solderMode(p: PartieN2, modeId: string): void {
  p.suspendus = p.suspendus.filter((id) => id !== modeId);
  p.differes = p.differes.filter((differe) => differe.modeId !== modeId);
  p.reapparitions = p.reapparitions.filter((item) => item.modeId !== modeId);
}

function poserReapparition(p: PartieN2, modeId: string, heure: number): void {
  p.reapparitions = p.reapparitions.filter((item) => item.modeId !== modeId);
  p.reapparitions.push({ modeId, heure });
}

function livrer(p: PartieN2): void {
  for (const commande of p.commandes) {
    if (commande.livree || commande.heureArrivee > p.heure + EPS) continue;
    commande.livree = true;
    const deja = p.stock.find((lot) => lot.ref === commande.ref && Math.abs(lot.prixUnitaire - commande.prixUnitaire) < 1e-6);
    if (deja) deja.qte += commande.qte;
    else p.stock.push({ ref: commande.ref, qte: commande.qte, prixUnitaire: commande.prixUnitaire });
    p.recit.push({
      tour: p.tour,
      heure: commande.heureArrivee,
      texte: `${quand(commande.heureArrivee)} — livraison ${commande.qte} × ${commande.ref}${commande.retard ? " (avec retard)" : ""}.`,
    });
  }
}

function prochaineLivraison(p: PartieN2): number | null {
  let meilleure: number | null = null;
  for (const commande of p.commandes) {
    if (commande.livree || commande.heureArrivee <= p.heure + EPS) continue;
    if (meilleure === null || commande.heureArrivee < meilleure) meilleure = commande.heureArrivee;
  }
  return meilleure;
}

function tirerRetard(p: PartieN2, probabilite: number): boolean {
  const tirage = suivant(p.rngRetard);
  p.rngRetard = tirage.state;
  return tirage.value < probabilite;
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

function chiffrer(eqId: string, panne: PanneN2, brut: ChiffreArgs): {
  detection: number;
  attente: number;
  reparation: number;
  remise: number;
  cout: DetailCout;
  tronque: boolean;
  pieceArrivee: boolean;
  reparationFaite: boolean;
} {
  const coupe = tronquer(brut.detection, brut.attente, brut.reparation, brut.remise, panne.heure, NIVEAU_2.nbTours * heuresParSemaine());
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

interface PousserArgs {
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
}

function pousserEvenement(p: PartieN2, args: PousserArgs): void {
  p.compteurEvenement += 1;
  p.evenements.push({
    id_evenement: identifiant("PA", p.compteurEvenement),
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
    duree_arret_totale_h: args.cout.ta,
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

function pousserForfait(
  p: PartieN2,
  fiche: { eqId: string; mode: ModeDefaillance },
  pieces: PieceFacturee[],
  prixKit: number,
  coutDirect: number,
): void {
  const politique = politiqueRemM1();
  p.compteurEvenement += 1;
  p.evenements.push({
    id_evenement: identifiant("PA", p.compteurEvenement),
    id_equipement: fiche.eqId,
    id_sous_ensemble: fiche.mode.id_sous_ensemble,
    id_mode_defaillance: fiche.mode.id_mode,
    description: fiche.mode.designation,
    type_maintenance: "preventive_systematique",
    action: "remplacement",
    reparation_provisoire: false,
    hors_temps_ouverture: true,
    debut_arret_h_ouverture: null,
    duree_detection_h: 0,
    duree_attente_logistique_h: 0,
    duree_reparation_active_h: politique.duree_h,
    duree_remise_en_service_h: 0,
    duree_arret_totale_h: politique.duree_h,
    nb_techniciens: politique.nb_techniciens,
    intervenant: "interne",
    cout_pieces_eur: prixKit,
    cout_main_oeuvre_eur: round2(coutDirect - prixKit),
    cout_sous_traitance_eur: 0,
    cout_direct_eur: coutDirect,
    cout_indirect_eur: 0,
    cout_total_eur: coutDirect,
    cout_arret_production_eur: 0,
    nb_rebuts_bouteilles: 0,
    cout_rebuts_eur: 0,
    tour: p.tour,
    rechute: false,
  });
  const refKit = pieces[0]?.ref ?? "kit";
  p.recit.push({
    tour: p.tour,
    heure: null,
    texte: `Samedi — préventif réalisé : ${politique.action} (${refKit}). Coût ${formatEuros(coutDirect)}, hors ouverture.`,
  });
}

function prixMoyen(p: PartieN2, ref: string, qte: number): number {
  let reste = qte;
  let total = 0;
  for (const lot of p.stock) {
    if (lot.ref !== ref || lot.qte <= 0 || reste <= 0) continue;
    const prend = Math.min(lot.qte, reste);
    total += prend * lot.prixUnitaire;
    reste -= prend;
  }
  if (reste > 0 || qte === 0) return pieceParRef(ref).prix_unitaire_eur;
  return round4(total / qte);
}

function consommer(p: PartieN2, ref: string, qte: number): PieceFacturee[] {
  const prix = prixMoyen(p, ref, qte);
  let reste = qte;
  for (const lot of p.stock) {
    if (lot.ref !== ref || lot.qte <= 0 || reste <= 0) continue;
    const prend = Math.min(lot.qte, reste);
    lot.qte -= prend;
    reste -= prend;
  }
  if (reste > 0) throw new Error(`Stock ${ref} insuffisant`);
  return [{ ref, quantite: qte, prixUnitaire: prix }];
}

function devisVide(erreur: string): DevisN2 {
  return {
    erreur,
    detection: 0,
    attente: 0,
    reparation: 0,
    remise: 0,
    pieces: [],
    rebuts: 0,
    depuisStock: false,
    cout: null,
    tronque: false,
    horsSpecialite: false,
    confort: false,
    achat: null,
  };
}

function tousLesModes(): { eqId: string; mode: ModeDefaillance }[] {
  const liste: { eqId: string; mode: ModeDefaillance }[] = [];
  for (const eq of usine.equipements) for (const mode of eq.modes) liste.push({ eqId: eq.id_equipement, mode });
  return liste;
}

function ficheMode(id: string): { eqId: string; mode: ModeDefaillance } {
  const trouve = tousLesModes().find((item) => item.mode.id_mode === id);
  if (!trouve) throw new Error(`Mode ${id} introuvable`);
  return trouve;
}

function evenementSpecial(id: string): EvenementSpecial | undefined {
  return usine.evenements.liste.find((item) => item.id_evenement === id);
}

function nombreParam(evenement: EvenementSpecial | undefined, cle: string, sinon: number): number {
  const valeur = evenement?.parametres?.[cle];
  return typeof valeur === "number" ? valeur : sinon;
}

function nomEquipement(id: string): string {
  return usine.equipements.find((eq) => eq.id_equipement === id)?.designation ?? id;
}

function nomCourt(id: string): string {
  const designation = usine.equipements.find((eq) => eq.id_equipement === id)?.designation ?? id;
  return designation.split(/[\s(]/)[0] || id;
}

function identifiant(prefixe: string, n: number): string {
  return `${prefixe}-${String(n).padStart(4, "0")}`;
}

function quand(heure: number): string {
  return libelleHoraire(heure, heuresParSemaine());
}

function formatHeuresCourt(h: number): string {
  return `${round4(h)} h`;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function round4(n: number): number {
  return Math.round(n * 10000) / 10000;
}
