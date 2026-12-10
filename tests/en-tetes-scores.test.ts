import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  COLONNES_BADGES,
  ENTETES_MEILLEUR,
  ENTETES_MEILLEUR_ANCIENS,
  ENTETES_SCORES,
  ENTETES_SCORES_ANCIENS,
  badgesEnvoiValides,
  comparerEnTetes,
} from "../src/online/en-tetes-scores";

const script = readFileSync(new URL("../apps-script/Code.gs", import.meta.url), "utf8");

describe("en-têtes du tableur", () => {
  it("ajoute les deux colonnes à la fin, et refuse un titre déplacé", () => {
    expect(ENTETES_SCORES.slice(-2)).toEqual([...COLONNES_BADGES]);
    expect(ENTETES_MEILLEUR.slice(-2)).toEqual([...COLONNES_BADGES]);
    expect(comparerEnTetes([], ENTETES_SCORES, ENTETES_SCORES_ANCIENS)).toEqual({ action: "ecrire" });
    expect(comparerEnTetes(["", ""], ENTETES_SCORES, ENTETES_SCORES_ANCIENS)).toEqual({ action: "ecrire" });
    expect(comparerEnTetes(ENTETES_SCORES, ENTETES_SCORES, ENTETES_SCORES_ANCIENS)).toEqual({ action: "ok" });
    expect(comparerEnTetes([...ENTETES_SCORES, ""], ENTETES_SCORES, ENTETES_SCORES_ANCIENS)).toEqual({ action: "ok" });
    expect(comparerEnTetes(ENTETES_SCORES_ANCIENS, ENTETES_SCORES, ENTETES_SCORES_ANCIENS)).toEqual({
      action: "ajouter",
      depuis: ENTETES_SCORES_ANCIENS.length,
      colonnes: [...COLONNES_BADGES],
    });
    expect(comparerEnTetes([...ENTETES_MEILLEUR_ANCIENS, "", ""], ENTETES_MEILLEUR, ENTETES_MEILLEUR_ANCIENS)).toEqual({
      action: "ajouter",
      depuis: ENTETES_MEILLEUR_ANCIENS.length,
      colonnes: [...COLONNES_BADGES],
    });
    const melange: string[] = [...ENTETES_SCORES_ANCIENS];
    melange.splice(2, 0, "Badges obtenus");
    expect(comparerEnTetes(melange, ENTETES_SCORES, ENTETES_SCORES_ANCIENS)).toEqual({ action: "refuser" });
    expect(comparerEnTetes([...ENTETES_SCORES_ANCIENS, "Autre"], ENTETES_SCORES, ENTETES_SCORES_ANCIENS)).toEqual({
      action: "refuser",
    });
  });

  it("reprend la même comparaison dans Code.gs", () => {
    const comparer = extraire("comparerEnTetes", ["listesEgales"]) as (
      presents: readonly unknown[],
      attendus: readonly string[],
      anciens: readonly string[],
    ) => ReturnType<typeof comparerEnTetes>;
    const cas = [
      [],
      ["", ""],
      [...ENTETES_SCORES],
      [...ENTETES_SCORES, ""],
      [...ENTETES_SCORES_ANCIENS],
      [...ENTETES_SCORES_ANCIENS, "", ""],
      [...ENTETES_MEILLEUR_ANCIENS],
      [...ENTETES_SCORES_ANCIENS, "Badges obtenus"],
    ];
    for (const presents of cas) {
      expect(comparer(presents, ENTETES_SCORES, ENTETES_SCORES_ANCIENS)).toEqual(
        comparerEnTetes(presents, ENTETES_SCORES, ENTETES_SCORES_ANCIENS),
      );
    }
    expect(script).toContain("feuille.getRange(1, decision.depuis + 1, 1, decision.colonnes.length).setValues([decision.colonnes])");
  });

  it("accepte un ancien envoi sans badges, et un envoi F1, F2 avec le bon nombre", () => {
    expect(badgesEnvoiValides("", 0)).toBe(true);
    expect(badgesEnvoiValides("F1, F2, F4", 3)).toBe(true);
    expect(badgesEnvoiValides("F1, F2", 3)).toBe(false);
    expect(badgesEnvoiValides("F1, F1", 2)).toBe(false);
    expect(badgesEnvoiValides("Oeil", 1)).toBe(false);
    expect(badgesEnvoiValides("", 1)).toBe(false);
    expect(badgesEnvoiValides("F1", 9)).toBe(false);
    const valider = extraire("validerBadges", ["entierDans"]) as (data: object) => { badges: string; nb: number | string } | null;
    expect(valider({ id: "x" })).toEqual({ badges: "", nb: "" });
    expect(valider({ badges_obtenus: "", nb_badges: 0 })).toEqual({ badges: "", nb: 0 });
    expect(valider({ badges_obtenus: "F1, F2", nb_badges: 2 })).toEqual({ badges: "F1, F2", nb: 2 });
    expect(valider({ badges_obtenus: "F1" })).toBeNull();
    expect(valider({ nb_badges: 0 })).toBeNull();
  });
});

function extraire(nom: string, voisines: readonly string[]): unknown {
  const morceaux = [texteFonction(script, nom), ...voisines.map((autre) => texteFonction(script, autre))];
  return new Function(`${morceaux.join("\n")}\nreturn ${nom};`)();
}

function texteFonction(source: string, nom: string): string {
  const debut = source.indexOf(`function ${nom}(`);
  if (debut < 0) throw new Error(nom);
  let profondeur = 0;
  for (let i = source.indexOf("{", debut); i < source.length; i += 1) {
    if (source[i] === "{") profondeur += 1;
    else if (source[i] === "}") {
      profondeur -= 1;
      if (profondeur === 0) return source.slice(debut, i + 1);
    }
  }
  throw new Error(nom);
}
