import { describe, expect, it } from "vitest";
import { detailNiveau1, detailNiveau2, sommePointsEnvoyes } from "../src/online/detail-points";
import { ligneSql, ligneValide, type LigneResultat } from "../src/online/ligne";
import { evaluerNiveau2, jouerNiveau2, politiqueReferenceN2 } from "../src/sim/partie-niveau2";
import { evaluerPartie, jouer, politiqueReference } from "../src/sim/partie";
import { noteSur20 } from "../src/sim/score";

const ID = "11111111-1111-4111-8111-111111111111";

describe("détail des points envoyé au tableur", () => {
  it("le niveau 1 envoie Ao, coût, justesse et la note /20 déjà calculée", () => {
    const partie = jouer("2026", politiqueReference);
    const evaluation = evaluerPartie(partie);
    const detail = detailNiveau1(evaluation.score);
    expect(detail.pointsTrs).toBeNull();
    expect(detail.pointsCalculs).toBeNull();
    expect(detail.pointsBons).toBeNull();
    expect(detail.pointsDepassement).toBeNull();
    expect(detail.trsPct).toBeNull();
    expect(detail.coutGlobal).toBeNull();
    expect(detail.coutReference).toBeNull();
    expect(detail.pointsAo).toBe(evaluation.score.pointsAo);
    expect(detail.pointsCout).toBe(evaluation.score.pointsCout);
    expect(detail.pointsJustesse).toBe(evaluation.score.pointsJustesse);
    expect(detail.note20).toBe(evaluation.score.note20);
    expect(detail.note20).toBe(noteSur20(evaluation.score.total));
    expect(sommePointsEnvoyes(detail, 1)).toBeCloseTo(evaluation.score.total, 6);
    const ligne = ligneNiveau(1, evaluation.score.total, evaluation.synthese.indicateurs.Ao, detail);
    expect(ligneValide(ligne)).toBe(true);
    expect(ligneSql(ligne).points_justesse).toBe(detail.pointsJustesse);
    expect(ligneSql(ligne).points_trs).toBeNull();
  });

  it("le niveau 2 envoie le détail déjà calculé, et la somme retrouve le score", () => {
    const partie = jouerNiveau2("2026", politiqueReferenceN2);
    const evaluation = evaluerNiveau2(partie);
    const detail = detailNiveau2(evaluation.score, evaluation.photo.trs, evaluation.coutGlobal, evaluation.coutReference);
    expect(detail.pointsJustesse).toBeNull();
    expect(detail.pointsAo).toBe(evaluation.score.pointsAo);
    expect(detail.pointsCout).toBe(evaluation.score.pointsCout);
    expect(detail.pointsTrs).toBe(evaluation.score.pointsTrs);
    expect(detail.pointsCalculs).toBe(evaluation.score.pointsCalculs);
    expect(detail.pointsBons).toBe(evaluation.score.pointsBon);
    expect(detail.pointsDepassement).toBe(evaluation.score.pointsDepassement);
    expect(detail.note20).toBe(evaluation.score.note20);
    expect(detail.trsPct).toBe(evaluation.photo.trs);
    expect(detail.coutGlobal).toBe(evaluation.coutGlobal);
    expect(detail.coutReference).toBe(evaluation.coutReference);
    expect(sommePointsEnvoyes(detail, 2)).toBeCloseTo(evaluation.score.total, 6);
    expect(evaluation.score.pointsJustesse).toBeCloseTo(
      evaluation.score.pointsCalculs + evaluation.score.pointsBon + evaluation.score.pointsDepassement,
      6,
    );
    const ligne = ligneNiveau(2, evaluation.score.total, evaluation.photo.parMachine.REM?.Ao ?? 0, detail);
    expect(ligneValide(ligne)).toBe(true);
    expect(ligneSql(ligne).note_sur_20).toBe(evaluation.score.note20);
    expect(ligneSql(ligne).points_justesse).toBeNull();
  });
});

function ligneNiveau(niveau: number, score: number, ao: number, detail: ReturnType<typeof detailNiveau1>): LigneResultat {
  return {
    id: ID,
    pseudo: "Charles D.",
    seed: "2026",
    niveau,
    score,
    ao,
    etoiles: 1,
    pctCalculsJustes: 98.94,
    versionJeu: "test",
    badgesObtenus: niveau === 2 ? "F1" : "",
    nbBadges: niveau === 2 ? 1 : 0,
    detail,
    oublisConsignation: "",
    ruptureCritique: "",
    oVibAchete: "",
  };
}
