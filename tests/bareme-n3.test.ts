import { describe, expect, it } from "vitest";
import {
  COUT_REFERENCE_N3,
  OBJECTIF_AO_N3_PCT,
  OBJECTIF_TRS_N3_PCT,
  POIDS_JUSTESSE_N3,
  POIDS_NIVEAU_3,
  calculerScoreNiveau3,
  mediane,
  pointsAoNiveau3,
} from "../src/sim/bareme-n3";
import { calibrerCoutReferenceN3 } from "../src/sim/partie-niveau3";

describe("niveau 3, barème /100", () => {
  it("pose les poids 30 / 25 / 20 / 25 et la justesse 8 / 8 / 6 / 3", () => {
    expect(POIDS_NIVEAU_3).toEqual({ ao: 30, cout: 25, trs: 20, justesse: 25 });
    expect(POIDS_JUSTESSE_N3).toEqual({ preuves: 8, lectures: 8, pc: 6, atelier: 3 });
    expect(OBJECTIF_AO_N3_PCT).toBe(93);
    expect(OBJECTIF_TRS_N3_PCT).toBe(65);
    expect(pointsAoNiveau3(93)).toBe(24);
    expect(pointsAoNiveau3(98)).toBe(30);
  });

  it("retire le malus sécurité avant étoiles et note /20, plafond −15", () => {
    const base = {
      aoGoulotPct: 98,
      trsPct: 75,
      coutGlobal: 10_000,
      coutReference: 10_000,
      creditPreuves: 1,
      creditLectures: 1,
      creditPc: 1,
      creditAtelier: 1,
      malusSecurite: 0,
      ruptureNonExcusee: false,
    };
    const parfait = calculerScoreNiveau3(base);
    expect(parfait.totalAvantMalus).toBe(100);
    expect(parfait.total).toBe(100);
    expect(parfait.etoiles).toBe(3);
    expect(parfait.note20).toBe(20);
    expect(parfait.passage).toBe(true);

    const malus = calculerScoreNiveau3({ ...base, malusSecurite: 15 });
    expect(malus.malusSecurite).toBe(15);
    expect(malus.total).toBe(85);
    expect(malus.etoiles).toBe(2);
    expect(malus.note20).toBe(17);

    const plafond = calculerScoreNiveau3({ ...base, malusSecurite: 40 });
    expect(plafond.malusSecurite).toBe(15);
    expect(plafond.total).toBe(85);

    const rupture = calculerScoreNiveau3({ ...base, ruptureNonExcusee: true });
    expect(rupture.passage).toBe(false);
  });

  it("calibre la médiane du coût global de référence sur 200 graines", () => {
    const calibre = calibrerCoutReferenceN3(200);
    expect(calibre.couts).toHaveLength(200);
    expect(calibre.mediane).toBe(mediane(calibre.couts));
    expect(calibre.mediane).toBe(COUT_REFERENCE_N3);
    expect(COUT_REFERENCE_N3).toBeGreaterThan(0);
  }, 60_000);
});
