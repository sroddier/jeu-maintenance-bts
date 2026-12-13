/**
 * Règles de game design du niveau 2 absentes de usine.json
 * (budget, techniciens, poids du score). Les délais, prix, outils,
 * EPI et majorations sont lus dans usine.json.
 */
import type { ModeDefaillance, Piece } from "./types";
import { etoiles, noteSur20, pointsCout, pointsDisponibilite } from "./score";
import { heuresParSemaine, pieceParRef, usine } from "./usine";
import { QUETES } from "./quetes";

export const NIVEAU_2 = {
  nbTours: 8,
  budgetGlobalEur: 15_000,
  plafondPiecesEur: 7_000,
  /** Motoréducteur : hors plafond pièces, dans l'enveloppe globale. */
  pieceHorsPlafond: "P-REM-04",
  objectifTrsPct: 65,
  objectifAoGoulotPct: 92,
} as const;

export interface TechnicienN2 {
  id: string;
  prenom: string;
  /** Pas de nom de famille : le GDD n'en donne pas pour Wissam. Sofia et Lucas sont cités par le prénom dans l'affectation. */
  specialite: "electrique" | "mecanique";
}

export const TECHNICIENS_N2: readonly TechnicienN2[] = [
  { id: "sofia", prenom: "Sofia", specialite: "electrique" },
  { id: "lucas", prenom: "Lucas", specialite: "mecanique" },
  { id: "wissam", prenom: "Wissam", specialite: "mecanique" },
];

export const OUTILS_QUETE = new Set(QUETES.map((quete) => quete.id));

export function technicienParId(id: string): TechnicienN2 {
  const tech = TECHNICIENS_N2.find((item) => item.id === id);
  if (!tech) throw new Error(`Technicien inconnu : ${id}`);
  return tech;
}

export function idGoulot(): string {
  let meilleur = usine.equipements[0];
  if (!meilleur) throw new Error("Aucun équipement");
  for (const eq of usine.equipements) {
    if (eq.cadence_nominale_bouteilles_par_h < meilleur.cadence_nominale_bouteilles_par_h) meilleur = eq;
  }
  return meilleur.id_equipement;
}

export function cadenceLigne(): number {
  const id = idGoulot();
  const eq = usine.equipements.find((item) => item.id_equipement === id);
  if (!eq) throw new Error("Goulot introuvable");
  return eq.cadence_nominale_bouteilles_par_h;
}

/** Arrondi au quart d'heure le plus proche, minimum 0,25 h. Demi-quart vers le haut, comme le précalcul de usine.json. */
export function arrondiQuartHeure(heures: number): number {
  const min = usine.organisation.hors_specialite.minimum_h;
  return Math.max(min, Math.round(heures * 4) / 4);
}

/**
 * Réparation active après majorations.
 * Hors spécialité ×1,25 et confort absent ×1,5 se multiplient, puis un seul arrondi.
 * Le confort ne s'applique pas au dépannage provisoire.
 * La sous-traitance ne porte ni la majoration hors spécialité (usine.json) ni le confort :
 * la quête d'outil ne la concerne pas.
 */
export function reparationMajoree(base: number, horsSpecialite: boolean, confortAbsent: boolean, palliatif: boolean): number {
  let facteur = 1;
  if (horsSpecialite) facteur *= 1 + usine.organisation.hors_specialite.majoration_reparation_active_pct / 100;
  if (confortAbsent && !palliatif) {
    facteur *= 1 + (usine.organisation.outillage_confort_absent?.majoration_reparation_active_pct ?? 50) / 100;
  }
  if (facteur === 1) return base;
  return arrondiQuartHeure(base * facteur);
}

export function horsSpecialite(mode: ModeDefaillance, techniciens: readonly string[]): boolean {
  if (techniciens.length === 0) return false;
  return !techniciens.some((id) => technicienParId(id).specialite === mode.specialite);
}

export function outilPhysiquementDisponible(idOutil: string): boolean {
  const outil = usine.outillages?.find((item) => item.id_outil === idOutil);
  return outil?.disponible_au_depart === true;
}

/** Outil de confort manquant pour une intervention interne. O-VIB est hors niveau 2. */
export function confortManquant(mode: ModeDefaillance, debloques: readonly string[]): boolean {
  for (const requis of mode.outillage_requis ?? []) {
    if (requis.exigence !== "confort") continue;
    if (requis.id_outil === "O-VIB") continue;
    if (OUTILS_QUETE.has(requis.id_outil)) {
      if (!debloques.includes(requis.id_outil)) return true;
      continue;
    }
    if (!outilPhysiquementDisponible(requis.id_outil)) return true;
  }
  return false;
}

/** Outils obligatoires encore verrouillés par une quête. L'interne est alors interdit. */
export function obligatoiresVerrouilles(mode: ModeDefaillance, debloques: readonly string[]): string[] {
  const ids: string[] = [];
  for (const requis of mode.outillage_requis ?? []) {
    if (requis.exigence !== "obligatoire") continue;
    if (requis.id_outil === "O-VIB") continue;
    if (OUTILS_QUETE.has(requis.id_outil) && !debloques.includes(requis.id_outil)) ids.push(requis.id_outil);
  }
  return ids;
}

export function epiAttendu(mode: ModeDefaillance): readonly string[] {
  return mode.epi ?? [];
}

export function epiComplet(mode: ModeDefaillance, choisis: readonly string[]): boolean {
  const attendu = [...epiAttendu(mode)].sort();
  const saisi = [...choisis].sort();
  return attendu.length === saisi.length && attendu.every((item, index) => item === saisi[index]);
}

export function catalogueEpi(): string[] {
  const set = new Set<string>();
  for (const eq of usine.equipements) {
    for (const mode of eq.modes) {
      for (const epi of mode.epi ?? []) set.add(epi);
    }
  }
  return [...set];
}

export function delaiExpressHeures(piece: Piece): number {
  if (typeof piece.delai_express_semaines !== "number") {
    throw new Error(`delai_express_semaines absent pour ${piece.ref}`);
  }
  return piece.delai_express_semaines * heuresParSemaine();
}

export function delaiStandardHeuresPiece(piece: Piece): number {
  return piece.delai_semaines * heuresParSemaine();
}

export function retardHeures(piece: Piece): number {
  return (piece.retard_possible_semaines ?? 0) * heuresParSemaine();
}

export interface LigneAchat {
  ref: string;
  qte: number;
  delai: "standard" | "express";
}

export interface DemandeDepassement {
  ref: string;
  qte: number;
  montant: number;
}

export interface LigneAchatResolue {
  ref: string;
  qte: number;
  delai: "standard" | "express";
  prixStandard: number;
  prixPaye: number;
  comptePlafond: number;
  depasse: boolean;
  acceptee: boolean;
  demandeJuste: boolean;
}

export interface ResultatBon {
  lignes: LigneAchatResolue[];
  cumulPieces: number;
  ajoutEnveloppe: number;
  passation: number;
  notesDepassement: { credit: 0 | 1 }[];
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

/**
 * Plafond pièces = quantité × prix unitaire standard, hors P-REM-04.
 * Le +50 % express et les 50 € de passation restent dans l'enveloppe, pas dans le plafond.
 * Demande remplie (référence, quantité, montant présents) : la ligne est commandée.
 * Demande juste : ces trois valeurs correspondent à la ligne, au tarif standard.
 * Demande absente : seule cette ligne n'est pas commandée.
 */
export function preparerBon(cumulPieces: number, lignes: readonly LigneAchat[], demandes: readonly DemandeDepassement[]): ResultatBon {
  let cumul = cumulPieces;
  let enveloppe = 0;
  let acceptees = 0;
  const restantes = demandes.map((demande) => ({ ...demande, prise: false }));
  const resolues: LigneAchatResolue[] = [];
  const notes: { credit: 0 | 1 }[] = [];
  for (const ligne of lignes) {
    if (!Number.isInteger(ligne.qte) || ligne.qte <= 0) continue;
    const piece = pieceParRef(ligne.ref);
    const prixStandard = round2(ligne.qte * piece.prix_unitaire_eur);
    const prixPaye = ligne.delai === "express" ? round2(prixStandard * (1 + usine.couts.majoration_express_pct / 100)) : prixStandard;
    const comptePlafond = ligne.ref === NIVEAU_2.pieceHorsPlafond ? 0 : prixStandard;
    const depasse = comptePlafond > 0 && cumul + comptePlafond > NIVEAU_2.plafondPiecesEur + 1e-6;
    let acceptee = true;
    let demandeJuste = false;
    if (depasse) {
      const index = restantes.findIndex((demande) => !demande.prise && demande.ref === ligne.ref && demande.qte === ligne.qte);
      const demande = index >= 0 ? restantes[index] : undefined;
      const remplie = !!demande && Number.isFinite(demande.montant);
      demandeJuste = remplie && Math.abs((demande?.montant ?? 0) - prixStandard) < 0.02;
      notes.push({ credit: demandeJuste ? 1 : 0 });
      if (!remplie || !demande) {
        acceptee = false;
      } else {
        demande.prise = true;
      }
    }
    if (acceptee) {
      cumul = round2(cumul + comptePlafond);
      enveloppe = round2(enveloppe + prixPaye);
      acceptees += 1;
    }
    resolues.push({
      ref: ligne.ref,
      qte: ligne.qte,
      delai: ligne.delai,
      prixStandard,
      prixPaye,
      comptePlafond,
      depasse,
      acceptee,
      demandeJuste,
    });
  }
  const passation = acceptees > 0 ? usine.couts.cout_passation_commande_eur ?? 0 : 0;
  return {
    lignes: resolues,
    cumulPieces: cumul,
    ajoutEnveloppe: round2(enveloppe + passation),
    passation,
    notesDepassement: notes,
  };
}

export function demandesPourPlafond(cumulPieces: number, lignes: readonly LigneAchat[]): DemandeDepassement[] {
  const sans = preparerBon(cumulPieces, lignes, []);
  return sans.lignes
    .filter((ligne) => ligne.depasse)
    .map((ligne) => ({ ref: ligne.ref, qte: ligne.qte, montant: ligne.prixStandard }));
}

export interface QuestionNote {
  credit: number;
}

export interface ScoreNiveau2 {
  pointsAo: number;
  pointsCout: number;
  pointsTrs: number;
  pointsJustesse: number;
  pointsCalculs: number;
  pointsBon: number;
  pointsDepassement: number;
  total: number;
  etoiles: 0 | 1 | 2 | 3;
  note20: number;
  justesseCalculs: number;
  objectifTrs: boolean;
  goulotPremierCoup: boolean;
  passage: boolean;
}

/**
 * Courbe d'Ao : même forme que le niveau 1, ramenée au poids 30 du GDD.
 * Courbe de TRS : 0 à 50 %, 16 à l'objectif 65 %, 20 à partir de 75 %.
 * Le GDD fixe les poids, pas ces courbes.
 */
export function pointsAoNiveau2(aoPct: number): number {
  return (pointsDisponibilite(aoPct) / 50) * 30;
}

export function pointsTrs(trsPct: number): number {
  if (trsPct >= 75) return 20;
  if (trsPct <= 50) return 0;
  if (trsPct >= NIVEAU_2.objectifTrsPct) {
    return 16 + ((trsPct - NIVEAU_2.objectifTrsPct) / (75 - NIVEAU_2.objectifTrsPct)) * 4;
  }
  return ((trsPct - 50) / (NIVEAU_2.objectifTrsPct - 50)) * 16;
}

export function ratioCredit(questions: readonly QuestionNote[]): number {
  if (questions.length === 0) return 1;
  return questions.reduce((somme, question) => somme + question.credit, 0) / questions.length;
}

/** Moyenne des calculs saisis. Une liste vide vaut 0, pas 100 %. */
export function ratioCalculs(questions: readonly QuestionNote[]): number {
  if (questions.length === 0) return 0;
  return questions.reduce((somme, question) => somme + question.credit, 0) / questions.length;
}

export function calculerScoreNiveau2(entree: {
  aoGoulotPct: number;
  trsPct: number;
  coutGlobal: number;
  coutReference: number;
  calculs: readonly QuestionNote[];
  bons: readonly QuestionNote[];
  depassements: readonly QuestionNote[];
  goulotPremierCoup: boolean;
}): ScoreNiveau2 {
  const pointsAo = pointsAoNiveau2(entree.aoGoulotPct);
  const pointsCoutV = pointsCout(entree.coutGlobal, entree.coutReference);
  const pointsTrsV = pointsTrs(entree.trsPct);
  const justesseCalculs = ratioCalculs(entree.calculs);
  // 18 × justesse. Les questions mêlent preuves et QCM (creditsIndicateurs). Les poids 5 et 2 ne changent pas.
  const pointsCalculs = 18 * justesseCalculs;
  const pointsBon = 5 * ratioCredit(entree.bons);
  const pointsDepassement = 2 * ratioCredit(entree.depassements);
  const pointsJustesse = pointsCalculs + pointsBon + pointsDepassement;
  const total = pointsAo + pointsCoutV + pointsTrsV + pointsJustesse;
  const et = etoiles(total);
  const objectifTrs = entree.trsPct + 1e-9 >= NIVEAU_2.objectifTrsPct;
  return {
    pointsAo,
    pointsCout: pointsCoutV,
    pointsTrs: pointsTrsV,
    pointsJustesse,
    pointsCalculs,
    pointsBon,
    pointsDepassement,
    total,
    etoiles: et,
    note20: noteSur20(total),
    justesseCalculs,
    objectifTrs,
    goulotPremierCoup: entree.goulotPremierCoup,
    passage: objectifTrs && entree.goulotPremierCoup && et >= 2 && justesseCalculs + 1e-12 >= 0.7,
  };
}
