import { evaluerNiveau3, type PartieN3 } from "../sim/partie-niveau3";
import { detailNiveau3 } from "./detail-points";
import { ligneValide, nombreEnvoi, versionCourante, type LigneResultat } from "./ligne";
import { normaliserPseudo, pseudoValide } from "./pseudo";

/**
 * Lit le bilan N3 déjà calculé. N'invente aucun point : evaluerNiveau3 reste la source.
 * Les 3 colonnes N3 partent avec la ligne : oublis, rupture, O-VIB.
 */
export function resultatDepuisPartieN3(partie: PartieN3, id: string): LigneResultat | null {
  if (partie.phase !== "termine") return null;
  if (!pseudoValide(partie.pseudo)) return null;
  const evaluation = evaluerNiveau3(partie);
  const ao = nombreEnvoi(evaluation.photo.parMachine.REM?.Ao ?? 0);
  const total = nombreEnvoi(evaluation.score.total);
  const pct = nombreEnvoi((evaluation.score.pointsJustesse / 25) * 100);
  if (ao === null || total === null || pct === null) return null;
  const badges = badgesNiveau3(partie);
  const ligne: LigneResultat = {
    id,
    pseudo: normaliserPseudo(partie.pseudo),
    seed: partie.seedLabel.trim(),
    niveau: 3,
    score: total,
    ao,
    etoiles: evaluation.score.etoiles,
    pctCalculsJustes: pct,
    versionJeu: versionCourante(),
    badgesObtenus: badges.badgesObtenus,
    nbBadges: badges.nbBadges,
    detail: detailNiveau3(evaluation.score, evaluation.photo.trs, evaluation.coutGlobal, evaluation.coutReference),
    oublisConsignation: oublisConsignationN3(partie),
    ruptureCritique: partie.ruptureNonExcusee ? "oui" : "non",
    oVibAchete: partie.budget.oVibAchete ? "oui" : "non",
  };
  return ligneValide(ligne) ? ligne : null;
}

/** Compte les oublis, mauvais types et erreurs d'ordre journalisés. */
export function oublisConsignationN3(partie: PartieN3): number {
  return partie.consignation.journal.filter((ligne) => ligne.motif !== "validee").length;
}

export function badgesNiveau3(partie: PartieN3): { badgesObtenus: string; nbBadges: number } {
  const badges: string[] = [];
  for (const id of ["F9", "F10", "F11"] as const) {
    if (partie.formationsFaites.includes(id)) badges.push(id);
  }
  if (partie.consignation.badgeConsignateur) badges.push("Consignateur");
  if (partie.badgePilote) badges.push("Pilote");
  return { badgesObtenus: badges.join(", "), nbBadges: badges.length };
}
