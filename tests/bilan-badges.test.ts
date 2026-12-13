import { describe, expect, it } from "vitest";
import { champsPhoto } from "../src/sim/partie-niveau2";
import { photoExerciceLigne } from "../src/sim/exercice-ligne";
import {
  appliquerBadgesAuxChamps,
  champsPourJustesse,
} from "../src/sim/formations-n2";
import {
  appliquerNiveau2,
  creditsIndicateurs,
  demarrerNiveau2,
  evaluerNiveau2,
  jouerNiveau2,
  politiqueReferenceN2,
  restaurerPartieN2,
  rejouerNiveau2,
  type PartieN2,
} from "../src/sim/partie-niveau2";
import { ratioCalculs } from "../src/sim/niveau2-regles";
import { creditCalcul, evaluerCalcul, nouveauChampCalcul, toleranceChamp, type ChampCalcul } from "../src/sim/saisie-niveau2";
import { jouer, politiqueReference } from "../src/sim/partie";

function jusquAuBilan(seed = "2026"): PartieN2 {
  let p = demarrerNiveau2(seed, "Nora L.");
  let garde = 0;
  while (p.phase !== "bilan" && p.phase !== "termine" && garde < 40) {
    p = appliquerNiveau2(p, politiqueReferenceN2(p));
    if (p.erreur) throw new Error(p.erreur);
    garde += 1;
  }
  return p;
}

describe("tolérance du bilan, niveau 2", () => {
  it("met A_ligne à ±0,1 point et laisse Ao, Do, Tp, Tq et TRS à ±0,05", () => {
    expect(toleranceChamp("aligne")).toBe(0.1);
    expect(toleranceChamp("ao-REM")).toBe(0.05);
    expect(toleranceChamp("do")).toBe(0.05);
    expect(toleranceChamp("tp")).toBe(0.05);
    expect(toleranceChamp("tq")).toBe(0.05);
    expect(toleranceChamp("trs")).toBe(0.05);
    expect(evaluerCalcul("aligne", "83,85", { attendu: 83.75 }).ok).toBe(true);
    expect(evaluerCalcul("aligne", "83,65", { attendu: 83.75 }).ok).toBe(true);
    expect(evaluerCalcul("aligne", "83,86", { attendu: 83.75 }).ok).toBe(false);
    expect(evaluerCalcul("ao-REM", "93,80", { attendu: 93.75 }).ok).toBe(true);
    expect(evaluerCalcul("ao-REM", "93,81", { attendu: 93.75 }).ok).toBe(false);
    expect(evaluerCalcul("trs", "75,02", { attendu: 74.97 }).ok).toBe(true);
    expect(evaluerCalcul("trs", "75,03", { attendu: 74.97 }).ok).toBe(false);
    expect(evaluerCalcul("do", "85,06", { attendu: 85 }).ok).toBe(false);
  });
});

describe("justesse des indicateurs", () => {
  it("ignore l'automatique avant le tour 8, le compte à 0 au tour 8, et vaut 0 si la liste est vide", () => {
    const auto = nouveauChampCalcul("aligne", "A_ligne (%)", 80);
    auto.rempliParLeJeu = true;
    auto.resolu = true;
    auto.valeurSaisie = 80;
    const saisi = nouveauChampCalcul("ao-REM", "Ao Remplisseuse (%)", 90);
    saisi.resolu = true;
    saisi.valeurSaisie = 90;
    const notes = creditsIndicateurs([
      bilan(4, [auto]),
      bilan(8, [auto, saisi]),
    ]);
    expect(notes).toEqual([{ credit: 0 }, { credit: 1 }]);
    expect(ratioCalculs(notes)).toBe(0.5);
    expect(ratioCalculs(creditsIndicateurs([bilan(3, [auto])]))).toBe(0);
    expect(ratioCalculs([])).toBe(0);
  });
});

function bilan(tour: number, champs: ChampCalcul[]): PartieN2["bilansClos"][number] {
  return { tour, tr: tour * 80, photo: photoExerciceLigne(), champs, qcm: [] };
}

describe("badges et bilan du niveau 2", () => {
  it("remplit le champ sans badge et le rend saisissable avec le badge", () => {
    const photo = photoExerciceLigne();
    const sans = appliquerBadgesAuxChamps(champsPhoto(photo), []);
    expect(sans.every((champ) => champ.rempliParLeJeu && champ.resolu)).toBe(true);
    expect(champsPourJustesse(sans)).toEqual([]);

    const avecAi = appliquerBadgesAuxChamps(sans, ["F4"]);
    const ai = avecAi.filter((champ) => champ.id.startsWith("ai-"));
    expect(ai.length).toBeGreaterThan(0);
    expect(ai.every((champ) => !champ.rempliParLeJeu && !champ.resolu)).toBe(true);
    expect(avecAi.filter((champ) => champ.id.startsWith("ao-")).every((champ) => champ.rempliParLeJeu)).toBe(true);
    expect(champsPourJustesse(avecAi).every((champ) => champ.id.startsWith("ai-"))).toBe(true);

    let p = jusquAuBilan();
    expect(p.phase).toBe("bilan");
    expect(p.bilan?.champs.every((champ) => champ.rempliParLeJeu)).toBe(true);
    p = appliquerNiveau2(p, { type: "formation", id: "F4", issue: "badge" });
    expect(p.journal.at(-1)).toEqual({ type: "formation", id: "F4", issue: "badge" });
    expect(p.formations.badges).toEqual(["F4"]);
    const ouverts = p.bilan?.champs.filter((champ) => champ.id.startsWith("ai-")) ?? [];
    expect(ouverts.every((champ) => !champ.rempliParLeJeu && !champ.resolu)).toBe(true);
    expect(p.bilan?.champs.filter((champ) => !champ.id.startsWith("ai-")).every((champ) => champ.rempliParLeJeu)).toBe(true);

    const valeurs: Record<string, string> = {};
    for (const champ of p.bilan?.champs ?? []) if (!champ.resolu) valeurs[champ.id] = "1";
    p = appliquerNiveau2(p, { type: "saisie", valeurs });
    p = appliquerNiveau2(p, { type: "saisie", valeurs });
    const notes = champsPourJustesse(p.bilan?.champs ?? []);
    expect(notes.length).toBe(ouverts.length);
    expect(notes.every((champ) => creditCalcul(champ) === 0)).toBe(true);
    expect((p.bilan?.champs ?? []).some((champ) => champ.rempliParLeJeu && creditCalcul(champ) === 1)).toBe(true);
  });

  it("retrouve les badges après rechargement, les remet à zéro pour une nouvelle partie, et les rejoue depuis le journal", () => {
    let p = jusquAuBilan();
    p = appliquerNiveau2(p, { type: "formation", id: "F1", issue: "badge" });
    p = appliquerNiveau2(p, { type: "formation", id: "F6", issue: "reportee" });
    const brut = JSON.parse(JSON.stringify(p)) as PartieN2;
    delete (brut as { formations?: unknown }).formations;
    const sansChamp = restaurerPartieN2({ ...brut, formations: undefined as unknown as PartieN2["formations"] });
    expect(sansChamp.formations.badges).toEqual([]);

    const relu = restaurerPartieN2(JSON.parse(JSON.stringify(p)) as PartieN2);
    expect(relu.formations.badges).toEqual(["F1"]);
    expect(relu.formations.reportees).toEqual(["F6"]);
    expect(relu.journal.some((decision) => decision.type === "formation" && decision.issue === "badge")).toBe(true);
    expect(relu.bilan?.champs.find((champ) => champ.id === "aligne")?.rempliParLeJeu).toBe(true);

    const neuve = demarrerNiveau2(p.seedLabel, p.pseudo);
    expect(neuve.formations.badges).toEqual([]);
    expect(neuve.journal).toEqual([]);

    const rejouee = rejouerNiveau2(p.seedLabel, p.pseudo, p.journal);
    expect(rejouee.formations.badges).toEqual(["F1"]);
    expect(rejouee.formations.reportees).toEqual(["F6"]);
  });

  it("laisse le niveau 1 figé et ne change pas la formule quand aucun champ n'est saisi", () => {
    const niveau1 = jouer("2026", politiqueReference);
    expect(niveau1.evenements.every((ev) => ev.id_equipement === "REM")).toBe(true);
    expect(niveau1.rng).toBe(440014105);
    const partie = jouerNiveau2("2026", politiqueReferenceN2);
    expect(partie.formations.badges).toEqual([]);
    expect(partie.bilansClos.every((bilan) => bilan.champs.every((champ) => champ.rempliParLeJeu))).toBe(true);
    expect(evaluerNiveau2(partie).score.justesseCalculs).toBe(0);
    expect(evaluerNiveau2(partie).score.pointsCalculs).toBe(0);
  });
});
