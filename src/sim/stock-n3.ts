/**
 * Stock, point de commande, possession et rupture critique du niveau 3.
 * Aucune commande automatique : l'alerte est visuelle dès que stock ≤ PC.
 */
import type { Piece } from "./types";
import { NIVEAU_3 } from "./niveau3-regles";
import { pieceParRef, tauxPossessionSemaine, usine } from "./usine";

export const PIECES_CRITIQUES_N3 = [
  "P-REM-01",
  "P-REM-02",
  "P-REM-03",
  "P-REM-04",
  "P-BOU-01",
  "P-FAR-01",
  "P-CON-02",
] as const;

export type RefCritiqueN3 = (typeof PIECES_CRITIQUES_N3)[number];

/** Au niveau 3, le réappro n'est jamais lancé tout seul. */
export const COMMANDE_AUTOMATIQUE_N3 = false;

export interface ResultatPointCommande {
  c: number;
  d: number;
  r: number;
  qInter: number;
  pc: number;
  ss: number;
}

export interface CorrigeCritique {
  ref: RefCritiqueN3;
  pc: number;
  ss: number;
  qInter: number;
  c: number;
  d: number;
  r: number;
}

export type PastilleCritique = "ok" | "orange" | "rouge";

export interface LigneCritique {
  ref: RefCritiqueN3;
  stock: number;
  pc: number;
  qInter: number;
  alerte: boolean;
  rupture: boolean;
  pastille: PastilleCritique;
}

export interface IndicateurCritiques {
  libelle: "Critiques 7/7";
  pieces: LigneCritique[];
  alertes: number;
  ruptures: number;
}

export type CauseRupture = "e03" | "e04" | null;

export interface ContexteRuptureN3 {
  tour: number;
  ref: string;
  stockDisponible: number;
  quantiteRequise: number;
  surveillanceOVib: boolean;
  casseRemM3: boolean;
  interventionProgrammeeRemM3: boolean;
  cause: CauseRupture;
  pcRegle: number;
  pcCorrige: number;
  commandeDesQueStockSousPc: boolean;
}

export type VerdictRuptureN3 =
  | {
      rupture: false;
      arretImmediat: false;
      excusee: false;
      gardeFou: null;
      arbitrage: null;
      motif: string;
    }
  | {
      rupture: true;
      arretImmediat: boolean;
      excusee: boolean;
      gardeFou: 1 | 2 | 3 | null;
      arbitrage: "express_ou_attente" | null;
      motif: string;
    };

export interface LotStockN3 {
  ref: string;
  qte: number;
  prixUnitaire: number;
}

function ceilMetier(n: number): number {
  const propre = Math.round(n * 1e10) / 1e10;
  return Math.ceil(propre - 1e-12);
}

/** R = ⌈D/2⌉, retard possible en semaines. */
export function retardPossibleSemaines(delaiSemaines: number): number {
  return ceilMetier(delaiSemaines / 2);
}

/**
 * PC = max(⌈c × (D + R)⌉, q_inter, 1), SS = PC − ⌈c × D⌉.
 * q_inter vaut 2 pour P-REM-01, 1 pour les autres critiques.
 */
export function calculerPointCommande(c: number, delaiSemaines: number, qInter: number): ResultatPointCommande {
  const r = retardPossibleSemaines(delaiSemaines);
  const pc = Math.max(ceilMetier(c * (delaiSemaines + r)), qInter, 1);
  const ss = pc - ceilMetier(c * delaiSemaines);
  return { c, d: delaiSemaines, r, qInter, pc, ss };
}

export function estPieceCritiqueN3(ref: string): ref is RefCritiqueN3 {
  return (PIECES_CRITIQUES_N3 as readonly string[]).includes(ref);
}

export function piecesCritiquesN3(source = usine): Piece[] {
  return PIECES_CRITIQUES_N3.map((ref) => {
    const piece = source.pieces.find((item) => item.ref === ref);
    if (!piece) throw new Error(`Pièce critique ${ref} absente de usine.json`);
    if (piece.critique !== true) throw new Error(`${ref} n'est pas marquée critique dans usine.json`);
    return piece;
  });
}

/** Quantité exigée par une intervention. P-REM-01 : 2 kits ; les autres critiques : 1. */
export function quantiteIntervention(ref: string, source = usine): number {
  let max = 0;
  for (const eq of source.equipements) {
    for (const mode of eq.modes) {
      for (const ligne of mode.consommation_corrective ?? []) {
        if (ligne.ref === ref) max = Math.max(max, ligne.quantite);
      }
      if ((mode.pieces_preventive ?? []).includes(ref)) max = Math.max(max, 1);
      if ((mode.pieces_corrective ?? []).includes(ref)) max = Math.max(max, 1);
    }
  }
  return Math.max(max, 1);
}

export function pointCommandePiece(piece: Piece, qInter = quantiteIntervention(piece.ref)): ResultatPointCommande {
  const c = piece.consommation_theorique_par_semaine;
  if (typeof c !== "number") throw new Error(`consommation_theorique_par_semaine absente pour ${piece.ref}`);
  return calculerPointCommande(c, piece.delai_semaines, qInter);
}

export function corrigeCritiquesN3(source = usine): CorrigeCritique[] {
  return piecesCritiquesN3(source).map((piece) => {
    const qInter = quantiteIntervention(piece.ref, source);
    const calcul = pointCommandePiece(piece, qInter);
    return {
      ref: piece.ref as RefCritiqueN3,
      pc: calcul.pc,
      ss: calcul.ss,
      qInter,
      c: calcul.c,
      d: calcul.d,
      r: calcul.r,
    };
  });
}

export function pcCorrige(ref: string, source = usine): number {
  const ligne = corrigeCritiquesN3(source).find((item) => item.ref === ref);
  if (!ligne) throw new Error(`${ref} n'est pas une pièce critique du niveau 3`);
  return ligne.pc;
}

/** Alerte visuelle seule : stock ≤ PC. Pas de commande automatique. */
export function alertePointCommande(stock: number, pc: number): boolean {
  return stock <= pc;
}

export function commandeAutomatiqueN3(): boolean {
  return COMMANDE_AUTOMATIQUE_N3;
}

export function stockInitialN3(source = usine): LotStockN3[] {
  return source.pieces.map((piece) => ({
    ref: piece.ref,
    qte: piece.stock_initial,
    prixUnitaire: piece.prix_unitaire_eur,
  }));
}

export function quantiteStockN3(stock: readonly LotStockN3[], ref: string): number {
  return stock.find((lot) => lot.ref === ref)?.qte ?? 0;
}

/**
 * Coût de possession d'une semaine sur le stock détenu : 0,4 % × Σ (qté × Pu).
 * Aligné sur F10 : 1 P-REM-04 (5 750 €) → 23 €/semaine.
 */
export function coutPossessionSemaineN3(stock: readonly LotStockN3[], source = usine): number {
  const valeur = stock.reduce((somme, lot) => somme + lot.qte * lot.prixUnitaire, 0);
  return round2(valeur * tauxPossessionSemaine(source));
}

/** Formule F10 : 0,004 × (Q/2 + SS) × Pu. Réservée au calcul pédagogique, pas au stock réel. */
export function coutPossessionF10(q: number, ss: number, prixUnitaire: number): number {
  return round2(NIVEAU_3.tauxPossessionParSemaine * (q / 2 + ss) * prixUnitaire);
}

export function semaineLivraisonPossiblePrem03(source = usine): number {
  return 1 + pieceParRef("P-REM-03", source).delai_semaines;
}

/**
 * Rupture critique : une intervention exige une pièce critique et le stock disponible
 * est strictement inférieur à la quantité requise. Un stock tombé à 0 après avoir
 * servi la panne n'est pas une rupture.
 */
export function evaluerRuptureCritique(ctx: ContexteRuptureN3): VerdictRuptureN3 {
  if (!estPieceCritiqueN3(ctx.ref)) {
    return {
      rupture: false,
      arretImmediat: false,
      excusee: false,
      gardeFou: null,
      arbitrage: null,
      motif: "Pièce non critique.",
    };
  }
  if (ctx.stockDisponible >= ctx.quantiteRequise) {
    return {
      rupture: false,
      arretImmediat: false,
      excusee: false,
      gardeFou: null,
      arbitrage: null,
      motif: "Stock suffisant pour l'intervention.",
    };
  }

  if (ctx.ref === "P-REM-03" && ctx.tour < semaineLivraisonPossiblePrem03()) {
    return {
      rupture: true,
      arretImmediat: false,
      excusee: false,
      gardeFou: 1,
      arbitrage: null,
      motif: "P-REM-03 : livraison impossible avant la semaine 4 si la commande part dès la semaine 1.",
    };
  }

  if (
    ctx.ref === "P-REM-04" &&
    ctx.surveillanceOVib &&
    !ctx.casseRemM3 &&
    !ctx.interventionProgrammeeRemM3
  ) {
    return {
      rupture: true,
      arretImmediat: false,
      excusee: false,
      gardeFou: 2,
      arbitrage: null,
      motif: "P-REM-04 : REM-M3 sous surveillance O-VIB, sans casse ni intervention programmée.",
    };
  }

  const causeFournisseur = ctx.cause === "e03" || ctx.cause === "e04";
  const pcSuffisant = ctx.pcRegle >= ctx.pcCorrige;
  if (causeFournisseur && pcSuffisant && ctx.commandeDesQueStockSousPc) {
    return {
      rupture: true,
      arretImmediat: false,
      excusee: true,
      gardeFou: 3,
      arbitrage: "express_ou_attente",
      motif: "Rupture excusée : E03 ou E04 alors que le PC était au corrigé et la commande est partie dès l'alerte.",
    };
  }

  return {
    rupture: true,
    arretImmediat: true,
    excusee: false,
    gardeFou: null,
    arbitrage: null,
    motif: `Rupture critique sur ${ctx.ref} : stock ${ctx.stockDisponible} < ${ctx.quantiteRequise}.`,
  };
}

export interface OptionsIndicateur {
  pcParRef: Record<string, number>;
  surveillanceOVib: boolean;
  casseRemM3: boolean;
  interventionProgrammeeRemM3: boolean;
  tour: number;
}

export function indicateurCritiquesN3(stock: readonly LotStockN3[], options: OptionsIndicateur): IndicateurCritiques {
  const pieces: LigneCritique[] = PIECES_CRITIQUES_N3.map((ref) => {
    const qte = quantiteStockN3(stock, ref);
    const pc = options.pcParRef[ref] ?? 0;
    const qInter = quantiteIntervention(ref);
    const verdict = evaluerRuptureCritique({
      tour: options.tour,
      ref,
      stockDisponible: qte,
      quantiteRequise: qInter,
      surveillanceOVib: options.surveillanceOVib,
      casseRemM3: options.casseRemM3,
      interventionProgrammeeRemM3: options.interventionProgrammeeRemM3,
      cause: null,
      pcRegle: pc,
      pcCorrige: pcCorrige(ref),
      commandeDesQueStockSousPc: false,
    });
    const rupture = verdict.rupture && verdict.arretImmediat;
    const alerte = alertePointCommande(qte, pc);
    const pastille: PastilleCritique = rupture ? "rouge" : alerte ? "orange" : "ok";
    return { ref, stock: qte, pc, qInter, alerte, rupture, pastille };
  });
  return {
    libelle: "Critiques 7/7",
    pieces,
    alertes: pieces.filter((ligne) => ligne.alerte).length,
    ruptures: pieces.filter((ligne) => ligne.rupture).length,
  };
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}
