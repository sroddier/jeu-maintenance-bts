/**
 * État minimal du moteur N3 pour le stock, le budget et la rupture.
 * La boucle Planifier → Événements → Intervenir → Bilan, la consignation
 * et la vibratoire seront branchées dans les PR suivantes.
 */
import {
  acheterOutilVibratoire,
  budgetInitialN3,
  coutGlobalN3,
  imputerBonN3,
  NIVEAU_3,
  oVibManquantSemaine1,
  preparerBonN3,
  type BudgetN3,
} from "./niveau3-regles";
import type { DemandeDepassement, LigneAchat } from "./niveau2-regles";
import {
  COMMANDE_AUTOMATIQUE_N3,
  alertePointCommande,
  commandeAutomatiqueN3,
  coutPossessionSemaineN3,
  estPieceCritiqueN3,
  evaluerRuptureCritique,
  indicateurCritiquesN3,
  pcCorrige,
  quantiteIntervention,
  quantiteStockN3,
  stockInitialN3,
  type CauseRupture,
  type IndicateurCritiques,
  type LotStockN3,
  type VerdictRuptureN3,
} from "./stock-n3";

export interface EtatMoteurN3 {
  tour: number;
  stock: LotStockN3[];
  pcParRef: Record<string, number>;
  budget: BudgetN3;
  surveillanceOVib: boolean;
  casseRemM3: boolean;
  interventionProgrammeeRemM3: boolean;
  /** Premier tour où stock ≤ PC, par pièce critique. */
  tourAlerte: Record<string, number>;
  /** Commande passée le tour même de l'alerte. */
  commandeDesAlerte: Record<string, boolean>;
  partieArretee: boolean;
  dernierVerdict: VerdictRuptureN3 | null;
}

export function demarrerMoteurN3(): EtatMoteurN3 {
  return {
    tour: 1,
    stock: stockInitialN3(),
    pcParRef: {},
    budget: budgetInitialN3(),
    surveillanceOVib: false,
    casseRemM3: false,
    interventionProgrammeeRemM3: false,
    tourAlerte: {},
    commandeDesAlerte: {},
    partieArretee: false,
    dernierVerdict: null,
  };
}

export function reglerPointCommande(etat: EtatMoteurN3, ref: string, pc: number): EtatMoteurN3 {
  if (!Number.isInteger(pc) || pc < 0) throw new Error("Le point de commande doit être un entier positif ou nul");
  const suivant = cloner(etat);
  suivant.pcParRef[ref] = pc;
  noterAlerte(suivant, ref);
  return suivant;
}

export function acheterOVibSemaine1(etat: EtatMoteurN3): EtatMoteurN3 {
  const suivant = cloner(etat);
  const achat = acheterOutilVibratoire(suivant.budget, suivant.tour);
  if (!achat.ok) throw new Error(achat.erreur ?? "Achat O-VIB refusé");
  suivant.budget = achat.budget;
  suivant.surveillanceOVib = true;
  return suivant;
}

export function passerCommandeN3(
  etat: EtatMoteurN3,
  lignes: readonly LigneAchat[],
  demandes: readonly DemandeDepassement[] = [],
): EtatMoteurN3 {
  if (COMMANDE_AUTOMATIQUE_N3 || commandeAutomatiqueN3()) {
    throw new Error("Le niveau 3 n'autorise pas la commande automatique");
  }
  const suivant = cloner(etat);
  const bon = preparerBonN3(suivant.budget.cumulPiecesEur, lignes, demandes);
  suivant.budget = imputerBonN3(suivant.budget, bon);
  for (const ligne of bon.lignes) {
    if (!ligne.acceptee) continue;
    noterCommandeAlerte(suivant, ligne.ref);
  }
  return suivant;
}

export function consommerPourIntervention(
  etat: EtatMoteurN3,
  ref: string,
  quantite: number,
  cause: CauseRupture = null,
): EtatMoteurN3 {
  const suivant = cloner(etat);
  const stock = quantiteStockN3(suivant.stock, ref);
  if (estPieceCritiqueN3(ref) && stock < quantite) {
    const verdict = evaluerRuptureCritique({
      tour: suivant.tour,
      ref,
      stockDisponible: stock,
      quantiteRequise: quantite,
      surveillanceOVib: suivant.surveillanceOVib,
      casseRemM3: suivant.casseRemM3,
      interventionProgrammeeRemM3: suivant.interventionProgrammeeRemM3,
      cause,
      pcRegle: suivant.pcParRef[ref] ?? 0,
      pcCorrige: pcCorrige(ref),
      commandeDesQueStockSousPc: suivant.commandeDesAlerte[ref] === true,
    });
    suivant.dernierVerdict = verdict;
    if (verdict.rupture && verdict.arretImmediat) suivant.partieArretee = true;
    return suivant;
  }
  if (stock < quantite) throw new Error(`Stock insuffisant pour ${ref}`);
  suivant.stock = suivant.stock.map((lot) => (lot.ref === ref ? { ...lot, qte: lot.qte - quantite } : lot));
  noterAlerte(suivant, ref);
  suivant.dernierVerdict = estPieceCritiqueN3(ref)
    ? evaluerRuptureCritique({
        tour: suivant.tour,
        ref,
        stockDisponible: stock,
        quantiteRequise: quantite,
        surveillanceOVib: suivant.surveillanceOVib,
        casseRemM3: suivant.casseRemM3,
        interventionProgrammeeRemM3: suivant.interventionProgrammeeRemM3,
        cause,
        pcRegle: suivant.pcParRef[ref] ?? 0,
        pcCorrige: estPieceCritiqueN3(ref) ? pcCorrige(ref) : 0,
        commandeDesQueStockSousPc: suivant.commandeDesAlerte[ref] === true,
      })
    : null;
  return suivant;
}

export function cloturerSemaineN3(etat: EtatMoteurN3): EtatMoteurN3 {
  const suivant = cloner(etat);
  const possession = coutPossessionSemaineN3(suivant.stock);
  suivant.budget = {
    ...suivant.budget,
    possessionCumuleeEur: round2(suivant.budget.possessionCumuleeEur + possession),
  };
  if (suivant.tour < NIVEAU_3.nbTours) suivant.tour += 1;
  return suivant;
}

export function indicateurEtatN3(etat: EtatMoteurN3): IndicateurCritiques {
  return indicateurCritiquesN3(etat.stock, {
    pcParRef: etat.pcParRef,
    surveillanceOVib: etat.surveillanceOVib,
    casseRemM3: etat.casseRemM3,
    interventionProgrammeeRemM3: etat.interventionProgrammeeRemM3,
    tour: etat.tour,
  });
}

export function alertesReapproN3(etat: EtatMoteurN3): string[] {
  return Object.keys(etat.pcParRef).filter((ref) => alertePointCommande(quantiteStockN3(etat.stock, ref), etat.pcParRef[ref] ?? 0));
}

export function coutGlobalEtatN3(etat: EtatMoteurN3, coutsInterventionsEur: number): number {
  return coutGlobalN3(etat.budget, coutsInterventionsEur);
}

export function doitAcheterOVib(etat: EtatMoteurN3): boolean {
  return oVibManquantSemaine1(etat.budget, etat.tour);
}

export function besoinIntervention(ref: string): number {
  return quantiteIntervention(ref);
}

function noterAlerte(etat: EtatMoteurN3, ref: string): void {
  if (!estPieceCritiqueN3(ref)) return;
  const pc = etat.pcParRef[ref];
  if (pc === undefined) return;
  if (!alertePointCommande(quantiteStockN3(etat.stock, ref), pc)) return;
  if (etat.tourAlerte[ref] === undefined) etat.tourAlerte[ref] = etat.tour;
}

function noterCommandeAlerte(etat: EtatMoteurN3, ref: string): void {
  if (!estPieceCritiqueN3(ref)) return;
  noterAlerte(etat, ref);
  if (etat.tourAlerte[ref] === etat.tour) etat.commandeDesAlerte[ref] = true;
}

function cloner(etat: EtatMoteurN3): EtatMoteurN3 {
  return structuredClone(etat);
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}
