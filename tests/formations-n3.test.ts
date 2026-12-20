import { describe, expect, it } from "vitest";
import {
  FORMATIONS_N3,
  corrigeF9Exercice,
  corrigeF10Exercice,
  corrigeF11Exercice,
  evaluerSaisieFormationN3,
  exerciceAtelierN3,
  formationN3DuTour,
  formationN3ParId,
  preuvePcN3,
  preuvePossessionN3,
  questionsBilanN3,
} from "../src/sim/formations-n3";
import { calculerPointCommande } from "../src/sim/stock-n3";

describe("niveau 3, formations F9 F10 F11", () => {
  it("place F9 en S2, F11 en S3 et F10 en S6 avec les corrigés expert", () => {
    expect(FORMATIONS_N3.map((f) => f.id)).toEqual(["F9", "F10", "F11"]);
    expect(formationN3DuTour(2)?.id).toBe("F9");
    expect(formationN3DuTour(3)?.id).toBe("F11");
    expect(formationN3DuTour(6)?.id).toBe("F10");
    expect(calculerPointCommande(0.8, 1, 1)).toMatchObject({ pc: 2, ss: 1 });
    expect(corrigeF9Exercice()).toEqual({ pc: 2, ss: 1 });
    expect(corrigeF10Exercice()).toEqual({ hebdo: 23, campagne: 184 });
    expect(corrigeF11Exercice()).toMatchObject({ pente: 0.5, alerte: 1, critique: 6.2, semaineAlerte: 4 });
  });

  it("applique les tolérances ±0, ±0,5 € et ±0,1 sem.", () => {
    const f9 = formationN3ParId("F9").exercice.saisies;
    expect(f9.every((s) => s.tolerance === 0)).toBe(true);
    expect(evaluerSaisieFormationN3(f9[0]!, "2").ok).toBe(true);
    expect(evaluerSaisieFormationN3(f9[0]!, "3").ok).toBe(false);

    const f10 = formationN3ParId("F10").exercice.saisies;
    expect(f10.every((s) => s.tolerance === 0.5)).toBe(true);
    expect(evaluerSaisieFormationN3(f10[0]!, "23,4").ok).toBe(true);
    expect(evaluerSaisieFormationN3(f10[0]!, "24").ok).toBe(false);
    expect(evaluerSaisieFormationN3(f10[1]!, "184").ok).toBe(true);

    const f11 = formationN3ParId("F11").exercice.saisies;
    expect(f11.find((s) => s.id === "alerte")?.tolerance).toBe(0.1);
    expect(f11.find((s) => s.id === "critique")?.tolerance).toBe(0.1);
    expect(evaluerSaisieFormationN3(f11.find((s) => s.id === "critique")!, "6,2").ok).toBe(true);
    expect(evaluerSaisieFormationN3(f11.find((s) => s.id === "critique")!, "6,4").ok).toBe(false);
  });

  it("prépare la preuve unique, 2 à 4 lectures et l'atelier final à 3 champs", () => {
    const preuve = preuvePcN3(0.1805, 4, 1);
    expect(preuve.attendu).toBe(2);
    expect(preuve.points).toBe(4);
    expect(preuvePossessionN3().attendu).toBe(23);
    const questions = questionsBilanN3(6, {
      absorbeH: 0.1,
      repercuteH: 0.2,
      ai: 99,
      ao: 97,
      pente: 0.4,
      v: 4.2,
    });
    expect(questions.length).toBeGreaterThanOrEqual(2);
    expect(questions.length).toBeLessThanOrEqual(4);
    expect(questions.map((q) => q.famille)).toEqual(expect.arrayContaining(["accumulations", "possession"]));
    expect(exerciceAtelierN3().saisies).toHaveLength(3);
  });
});
