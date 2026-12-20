/**
 * Barème du niveau 3, sur 100.
 * 30 Ao goulot (objectif 93 %) / 25 coût global / 20 TRS (objectif ≥ 65 %) / 25 justesse,
 * moins le malus sécurité plafonné à 15, retiré avant étoiles et note /20.
 */
import { etoiles, noteSur20, pointsCout } from "./score";
import { pointsTrs } from "./niveau2-regles";
import { PLAFOND_MALUS_SECURITE } from "./consignation-n3";

export const POIDS_NIVEAU_3 = { ao: 30, cout: 25, trs: 20, justesse: 25 } as const;
export const OBJECTIF_AO_N3_PCT = 93;
export const OBJECTIF_TRS_N3_PCT = 65;
export const POIDS_JUSTESSE_N3 = { preuves: 8, lectures: 8, pc: 6, atelier: 3 } as const;

/**
 * Médiane du coût global de la politique de référence N3, calibrée sur 200 graines.
 * Mise à jour après `calibrerCoutReferenceN3`.
 */
export let COUT_REFERENCE_N3 = 136_024.67;

export function fixerCoutReferenceN3(valeur: number): void {
  COUT_REFERENCE_N3 = valeur;
}

export interface EntreeScoreN3 {
  aoGoulotPct: number;
  trsPct: number;
  coutGlobal: number;
  coutReference: number;
  creditPreuves: number;
  creditLectures: number;
  creditPc: number;
  creditAtelier: number;
  malusSecurite: number;
  ruptureNonExcusee: boolean;
}

export interface ScoreNiveau3 {
  pointsAo: number;
  pointsCout: number;
  pointsTrs: number;
  pointsJustesse: number;
  pointsPreuves: number;
  pointsLectures: number;
  pointsPc: number;
  pointsAtelier: number;
  malusSecurite: number;
  totalAvantMalus: number;
  total: number;
  etoiles: 0 | 1 | 2 | 3;
  note20: number;
  passage: boolean;
}

export function pointsAoNiveau3(aoPct: number): number {
  const max = POIDS_NIVEAU_3.ao;
  if (aoPct >= 98) return max;
  if (aoPct <= 70) return 0;
  if (aoPct >= OBJECTIF_AO_N3_PCT) {
    const partiel = 24;
    return partiel + ((aoPct - OBJECTIF_AO_N3_PCT) / (98 - OBJECTIF_AO_N3_PCT)) * (max - partiel);
  }
  return ((aoPct - 70) / (OBJECTIF_AO_N3_PCT - 70)) * 24;
}

export function calculerScoreNiveau3(entree: EntreeScoreN3): ScoreNiveau3 {
  const pointsAo = pointsAoNiveau3(entree.aoGoulotPct);
  const pointsCoutV = pointsCout(entree.coutGlobal, entree.coutReference);
  const pointsTrsV = pointsTrs(entree.trsPct);
  const pointsPreuves = POIDS_JUSTESSE_N3.preuves * clamp01(entree.creditPreuves);
  const pointsLectures = POIDS_JUSTESSE_N3.lectures * clamp01(entree.creditLectures);
  const pointsPc = POIDS_JUSTESSE_N3.pc * clamp01(entree.creditPc);
  const pointsAtelier = POIDS_JUSTESSE_N3.atelier * clamp01(entree.creditAtelier);
  const pointsJustesse = pointsPreuves + pointsLectures + pointsPc + pointsAtelier;
  const totalAvantMalus = pointsAo + pointsCoutV + pointsTrsV + pointsJustesse;
  const malus = Math.min(PLAFOND_MALUS_SECURITE, Math.max(0, entree.malusSecurite));
  const total = Math.max(0, totalAvantMalus - malus);
  const et = etoiles(total);
  return {
    pointsAo,
    pointsCout: pointsCoutV,
    pointsTrs: pointsTrsV,
    pointsJustesse,
    pointsPreuves,
    pointsLectures,
    pointsPc,
    pointsAtelier,
    malusSecurite: malus,
    totalAvantMalus,
    total,
    etoiles: et,
    note20: noteSur20(total),
    passage: !entree.ruptureNonExcusee,
  };
}

export function mediane(valeurs: readonly number[]): number {
  if (valeurs.length === 0) throw new Error("Médiane d'une liste vide");
  const tri = [...valeurs].sort((a, b) => a - b);
  const milieu = Math.floor(tri.length / 2);
  if (tri.length % 2 === 1) return tri[milieu] ?? 0;
  return round2(((tri[milieu - 1] ?? 0) + (tri[milieu] ?? 0)) / 2);
}

function clamp01(n: number): number {
  if (n <= 0) return 0;
  if (n >= 1) return 1;
  return n;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}
