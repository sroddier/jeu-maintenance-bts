import type { Score } from "../sim/score";
import type { ScoreNiveau2 } from "../sim/niveau2-regles";
import type { ScoreNiveau3 } from "../sim/bareme-n3";

/**
 * Détail déjà calculé par le jeu. null : la colonne ne concerne pas ce niveau,
 * la cellule du tableur reste vide. Aucun point n'est recalculé ici.
 */
export interface DetailPoints {
  pointsAo: number | null;
  pointsCout: number | null;
  pointsTrs: number | null;
  pointsCalculs: number | null;
  pointsBons: number | null;
  pointsDepassement: number | null;
  pointsJustesse: number | null;
  note20: number | null;
  trsPct: number | null;
  coutGlobal: number | null;
  coutReference: number | null;
}

export function detailNiveau1(score: Score): DetailPoints {
  return {
    pointsAo: score.pointsAo,
    pointsCout: score.pointsCout,
    pointsTrs: null,
    pointsCalculs: null,
    pointsBons: null,
    pointsDepassement: null,
    pointsJustesse: score.pointsJustesse,
    note20: score.note20,
    trsPct: null,
    coutGlobal: null,
    coutReference: null,
  };
}

export function detailNiveau2(
  score: ScoreNiveau2,
  trsPct: number,
  coutGlobal: number,
  coutReference: number,
): DetailPoints {
  return {
    pointsAo: score.pointsAo,
    pointsCout: score.pointsCout,
    pointsTrs: score.pointsTrs,
    pointsCalculs: score.pointsCalculs,
    pointsBons: score.pointsBon,
    pointsDepassement: score.pointsDepassement,
    pointsJustesse: null,
    note20: score.note20,
    trsPct,
    coutGlobal,
    coutReference,
  };
}

export function detailNiveau3(
  score: ScoreNiveau3,
  trsPct: number,
  coutGlobal: number,
  coutReference: number,
): DetailPoints {
  return {
    pointsAo: score.pointsAo,
    pointsCout: score.pointsCout,
    pointsTrs: score.pointsTrs,
    pointsCalculs: null,
    pointsBons: null,
    pointsDepassement: null,
    pointsJustesse: score.pointsJustesse,
    note20: score.note20,
    trsPct,
    coutGlobal,
    coutReference,
  };
}

/** Somme des points envoyés pour ce niveau. Sert à vérifier qu'elle retrouve le score /100. */
export function sommePointsEnvoyes(detail: DetailPoints, niveau: 1 | 2 | 3): number {
  if (niveau === 1) {
    return (detail.pointsAo ?? 0) + (detail.pointsCout ?? 0) + (detail.pointsJustesse ?? 0);
  }
  if (niveau === 3) {
    return (detail.pointsAo ?? 0) + (detail.pointsCout ?? 0) + (detail.pointsTrs ?? 0) + (detail.pointsJustesse ?? 0);
  }
  return (
    (detail.pointsAo ?? 0) +
    (detail.pointsCout ?? 0) +
    (detail.pointsTrs ?? 0) +
    (detail.pointsCalculs ?? 0) +
    (detail.pointsBons ?? 0) +
    (detail.pointsDepassement ?? 0)
  );
}
