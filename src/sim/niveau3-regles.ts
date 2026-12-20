/**
 * Règles de game design du niveau 3 absentes de usine.json
 * (durée, enveloppe, plafond, O-VIB, événements actifs).
 * Prix, délais, stocks, consommation et catalogue d'événements restent lus dans usine.json.
 *
 * Les PR suivantes brancheront ici la consignation, la surveillance vibratoire,
 * les formations F9–F11 et le barème N3, sans modifier le niveau 1 ni le niveau 2.
 */
import type { EvenementSpecial } from "./types";
import { TECHNICIENS_N2, type LigneAchat, type DemandeDepassement, preparerBon, type ResultatBon } from "./niveau2-regles";
import { heuresParSemaine, pieceParRef, usine } from "./usine";

export const NIVEAU_3 = {
  nbTours: 8,
  heuresParSemaine: 80,
  /** 8 × 80 h. */
  heuresOuverture: 640,
  budgetGlobalEur: 15_000,
  plafondPiecesEur: 7_000,
  /** Motoréducteur : hors plafond pièces, dans l'enveloppe globale. */
  pieceHorsPlafond: "P-REM-04",
  outilVibratoire: "O-VIB",
  /** Semaine d'achat obligatoire de l'analyseur. */
  semaineAchatOVib: 1,
  tauxPossessionParSemaine: 0.004,
  absorptionMinutes: 10,
  penaliteArretEurParH: 1_200,
} as const;

/** Même équipe qu'au niveau 2 : Sofia, Lucas, Wissam. */
export const TECHNICIENS_N3 = TECHNICIENS_N2;

/** Événements joués au niveau 3. E05, E06 et E07 restent hors de ce niveau. */
export const EVENEMENTS_ACTIFS_N3 = ["E01", "E02", "E03", "E04", "E08"] as const;

export type IdEvenementN3 = (typeof EVENEMENTS_ACTIFS_N3)[number];

export function evenementActifNiveau3(id: string): boolean {
  return (EVENEMENTS_ACTIFS_N3 as readonly string[]).includes(id);
}

export function evenementsActifsNiveau3(source = usine): EvenementSpecial[] {
  return source.evenements.liste.filter(
    (evenement) => evenement.niveaux.includes(3) && evenementActifNiveau3(evenement.id_evenement),
  );
}

export function evenementSpecialN3(id: string, source = usine): EvenementSpecial | undefined {
  return evenementsActifsNiveau3(source).find((item) => item.id_evenement === id);
}

export function heuresOuvertureNiveau3(source = usine): number {
  return NIVEAU_3.nbTours * heuresParSemaine(source);
}

export function prixOutilVibratoire(source = usine): number {
  const outil = source.outillages?.find((item) => item.id_outil === NIVEAU_3.outilVibratoire);
  if (!outil) throw new Error("O-VIB absent du catalogue d'outillage");
  return outil.prix_eur;
}

export interface BudgetN3 {
  /** Dépenses imputées à l'enveloppe courante de 15 000 €. */
  enveloppeEur: number;
  /** Cumul pièces au tarif standard, hors P-REM-04 et hors O-VIB. */
  cumulPiecesEur: number;
  /** Investissement outillage (O-VIB), hors enveloppe, dans le coût global. */
  investissementOutilEur: number;
  possessionCumuleeEur: number;
  passationCumuleeEur: number;
  oVibAchete: boolean;
}

export function budgetInitialN3(): BudgetN3 {
  return {
    enveloppeEur: 0,
    cumulPiecesEur: 0,
    investissementOutilEur: 0,
    possessionCumuleeEur: 0,
    passationCumuleeEur: 0,
    oVibAchete: false,
  };
}

export interface AchatOVib {
  ok: boolean;
  erreur: string | null;
  prixEur: number;
  budget: BudgetN3;
}

/**
 * Achat obligatoire dès la semaine 1.
 * Hors enveloppe de 15 000 €, hors plafond pièces, inclus dans le coût global.
 */
export function acheterOutilVibratoire(budget: BudgetN3, tour: number): AchatOVib {
  const prixEur = prixOutilVibratoire();
  if (budget.oVibAchete) {
    return { ok: false, erreur: "L'analyseur vibratoire est déjà acheté.", prixEur, budget };
  }
  if (tour !== NIVEAU_3.semaineAchatOVib) {
    return { ok: false, erreur: "L'analyseur vibratoire s'achète dès la semaine 1.", prixEur, budget };
  }
  return {
    ok: true,
    erreur: null,
    prixEur,
    budget: {
      ...budget,
      oVibAchete: true,
      investissementOutilEur: round2(budget.investissementOutilEur + prixEur),
    },
  };
}

export function oVibManquantSemaine1(budget: BudgetN3, tour: number): boolean {
  return tour === NIVEAU_3.semaineAchatOVib && !budget.oVibAchete;
}

/** Réutilise le plafond pièces du niveau 2 (7 000 €, hors P-REM-04). O-VIB n'y entre jamais. */
export function preparerBonN3(
  cumulPieces: number,
  lignes: readonly LigneAchat[],
  demandes: readonly DemandeDepassement[],
): ResultatBon {
  return preparerBon(cumulPieces, lignes, demandes);
}

export function imputerBonN3(budget: BudgetN3, bon: ResultatBon): BudgetN3 {
  return {
    ...budget,
    enveloppeEur: round2(budget.enveloppeEur + bon.ajoutEnveloppe),
    cumulPiecesEur: bon.cumulPieces,
    passationCumuleeEur: round2(budget.passationCumuleeEur + bon.passation),
  };
}

export function depasseEnveloppeN3(enveloppeEur: number, ajout = 0): boolean {
  return enveloppeEur + ajout > NIVEAU_3.budgetGlobalEur + 1e-6;
}

/**
 * Coût global N3 : interventions + passation + possession + investissement O-VIB.
 * L'enveloppe courante ne retient pas O-VIB ni la possession.
 */
export function coutGlobalN3(budget: BudgetN3, coutsInterventionsEur: number): number {
  return round2(
    coutsInterventionsEur + budget.passationCumuleeEur + budget.possessionCumuleeEur + budget.investissementOutilEur,
  );
}

export function pieceHorsPlafondN3(ref: string): boolean {
  return ref === NIVEAU_3.pieceHorsPlafond;
}

export function prixPiece(ref: string): number {
  return pieceParRef(ref).prix_unitaire_eur;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}
