import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  COLONNES_BADGES,
  COLONNES_DETAIL,
  COLONNES_N3,
  ENTETES_MEILLEUR,
  ENTETES_MEILLEUR_ANCIENS,
  ENTETES_MEILLEUR_BADGES,
  ENTETES_MEILLEUR_DETAIL,
  ENTETES_SCORES,
  ENTETES_SCORES_ANCIENS,
  ENTETES_SCORES_BADGES,
  ENTETES_SCORES_DETAIL,
  badgesEnvoiValides,
  comparerEnTetes,
} from "../src/online/en-tetes-scores";

const script = readFileSync(new URL("../apps-script/Code.gs", import.meta.url), "utf8");

const HISTO_SCORES = [ENTETES_SCORES_ANCIENS, ENTETES_SCORES_BADGES, ENTETES_SCORES_DETAIL];
const HISTO_MEILLEUR = [ENTETES_MEILLEUR_ANCIENS, ENTETES_MEILLEUR_BADGES, ENTETES_MEILLEUR_DETAIL];

describe("en-têtes du tableur", () => {
  it("ajoute le détail après les badges, depuis les deux anciens jeux de titres", () => {
    expect(ENTETES_SCORES.slice(-COLONNES_N3.length)).toEqual([...COLONNES_N3]);
    expect(ENTETES_SCORES.slice(-COLONNES_N3.length - COLONNES_DETAIL.length, -COLONNES_N3.length)).toEqual([...COLONNES_DETAIL]);
    expect(ENTETES_SCORES.slice(-COLONNES_N3.length - COLONNES_DETAIL.length - 2, -COLONNES_N3.length - COLONNES_DETAIL.length)).toEqual([...COLONNES_BADGES]);
    expect(ENTETES_MEILLEUR.slice(-COLONNES_N3.length)).toEqual([...COLONNES_N3]);
    expect(comparerEnTetes([], ENTETES_SCORES, HISTO_SCORES)).toEqual({ action: "ecrire" });
    expect(comparerEnTetes(ENTETES_SCORES, ENTETES_SCORES, HISTO_SCORES)).toEqual({ action: "ok" });
    expect(comparerEnTetes(ENTETES_SCORES_ANCIENS, ENTETES_SCORES, HISTO_SCORES)).toEqual({
      action: "ajouter",
      depuis: ENTETES_SCORES_ANCIENS.length,
      colonnes: [...COLONNES_BADGES, ...COLONNES_DETAIL, ...COLONNES_N3],
    });
    expect(comparerEnTetes(ENTETES_SCORES_BADGES, ENTETES_SCORES, HISTO_SCORES)).toEqual({
      action: "ajouter",
      depuis: ENTETES_SCORES_BADGES.length,
      colonnes: [...COLONNES_DETAIL, ...COLONNES_N3],
    });
    expect(comparerEnTetes(ENTETES_SCORES_DETAIL, ENTETES_SCORES, HISTO_SCORES)).toEqual({
      action: "ajouter",
      depuis: ENTETES_SCORES_DETAIL.length,
      colonnes: [...COLONNES_N3],
    });
    expect(comparerEnTetes([...ENTETES_MEILLEUR_BADGES, ""], ENTETES_MEILLEUR, HISTO_MEILLEUR)).toEqual({
      action: "ajouter",
      depuis: ENTETES_MEILLEUR_BADGES.length,
      colonnes: [...COLONNES_DETAIL, ...COLONNES_N3],
    });
    expect(comparerEnTetes(ENTETES_MEILLEUR_DETAIL, ENTETES_MEILLEUR, HISTO_MEILLEUR)).toEqual({
      action: "ajouter",
      depuis: ENTETES_MEILLEUR_DETAIL.length,
      colonnes: [...COLONNES_N3],
    });
    expect(comparerEnTetes(ENTETES_MEILLEUR_ANCIENS, ENTETES_MEILLEUR, HISTO_MEILLEUR).action).toBe("ajouter");
    const melange: string[] = [...ENTETES_SCORES_ANCIENS];
    melange.splice(2, 0, "Badges obtenus");
    expect(comparerEnTetes(melange, ENTETES_SCORES, HISTO_SCORES)).toEqual({ action: "refuser" });
  });

  it("reprend la même comparaison dans Code.gs", () => {
    const comparer = extraire("comparerEnTetes", ["listesEgales", "estPrefixe"]) as (
      presents: readonly unknown[],
      attendus: readonly string[],
      historiques: readonly (readonly string[])[],
    ) => ReturnType<typeof comparerEnTetes>;
    const cas = [
      [],
      ["", ""],
      [...ENTETES_SCORES],
      [...ENTETES_SCORES, ""],
      [...ENTETES_SCORES_ANCIENS],
      [...ENTETES_SCORES_BADGES],
      [...ENTETES_SCORES_DETAIL],
      [...ENTETES_SCORES_BADGES, "", ""],
      [...ENTETES_MEILLEUR_ANCIENS],
      [...ENTETES_MEILLEUR_BADGES],
      [...ENTETES_MEILLEUR_DETAIL],
      [...ENTETES_SCORES_ANCIENS, "Badges obtenus"],
    ];
    for (const presents of cas) {
      expect(comparer(presents, ENTETES_SCORES, HISTO_SCORES)).toEqual(
        comparerEnTetes(presents, ENTETES_SCORES, HISTO_SCORES),
      );
      expect(comparer(presents, ENTETES_MEILLEUR, HISTO_MEILLEUR)).toEqual(
        comparerEnTetes(presents, ENTETES_MEILLEUR, HISTO_MEILLEUR),
      );
    }
    expect(script).toContain("feuille.getRange(1, decision.depuis + 1, 1, decision.colonnes.length).setValues([decision.colonnes])");
  });

  it("accepte un ancien envoi sans badges, et un envoi F1, F2 avec le bon nombre", () => {
    expect(badgesEnvoiValides("", 0)).toBe(true);
    expect(badgesEnvoiValides("F1, F2, F4", 3)).toBe(true);
    expect(badgesEnvoiValides("F9, F10, F11, Consignateur, Pilote", 5)).toBe(true);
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
