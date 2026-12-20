import { describe, expect, it } from "vitest";
import { VERSION_JEU } from "../src/online/config";
import { resultatDepuisPartie } from "../src/online/depuis-partie";
import { deposerResultat, renvoyerFile, type ClientResultats, type ErreurEnvoi } from "../src/online/envoi";
import { lireFile } from "../src/online/file";
import { ligneSql, type LigneResultat } from "../src/online/ligne";
import { CONSIGNE_PRENOM, MESSAGE_PSEUDO, pseudoValide } from "../src/online/pseudo";
import { stockageMemoire } from "../src/online/stockage";
import { evaluerPartie, jouer, politiqueReference, demarrer } from "../src/sim/partie";

const ID_A = "11111111-1111-4111-8111-111111111111";
const ID_B = "22222222-2222-4222-8222-222222222222";

describe("prénom", () => {
  it("accepte le prénom et l'initiale, avec accent, tiret, underscore ou point", () => {
    expect(pseudoValide("camille")).toBe(true);
    expect(pseudoValide("  Jean-Luc  ")).toBe(true);
    expect(pseudoValide("élève_2")).toBe(true);
    expect(pseudoValide("Éloïse")).toBe(true);
    expect(pseudoValide("A B")).toBe(true);
    expect(pseudoValide("Karim B.")).toBe(true);
    expect(pseudoValide("Zoé L.")).toBe(true);
    expect(pseudoValide("Jean-Luc M.")).toBe(true);
    expect(pseudoValide("  Karim B.  ")).toBe(true);
    expect(CONSIGNE_PRENOM).toBe("Ton prénom et l'initiale de ton nom (ex. : Karim B.)");
    expect(MESSAGE_PSEUDO.toLowerCase()).toContain("prénom");
    expect(MESSAGE_PSEUDO.toLowerCase()).not.toContain("pseudo");
  });

  it("refuse un prénom trop court, trop long, sans lettre ou avec un autre signe", () => {
    expect(pseudoValide("ab")).toBe(false);
    expect(pseudoValide("..")).toBe(false);
    expect(pseudoValide("...")).toBe(false);
    expect(pseudoValide("123")).toBe(false);
    expect(pseudoValide("a".repeat(21))).toBe(false);
    expect(pseudoValide(`${"a".repeat(19)}.`)).toBe(true);
    expect(pseudoValide(`${"a".repeat(20)}.`)).toBe(false);
    expect(pseudoValide("   ")).toBe(false);
    expect(pseudoValide("___")).toBe(false);
    expect(pseudoValide("nom@mail")).toBe(false);
    expect(pseudoValide("L'élève")).toBe(false);
    expect(pseudoValide("")).toBe(false);
  });
});

describe("ligne envoyée", () => {
  it("reprend le score de la graine 2026, sans le recalculer", () => {
    const partie = jouer("2026", politiqueReference);
    const evaluation = evaluerPartie(partie);
    const ligne = resultatDepuisPartie(partie, ID_A);
    expect(ligne).not.toBeNull();
    expect(ligneSql(ligne!)).toEqual({
      id: ID_A,
      pseudo: "simulation",
      seed: "2026",
      niveau: 1,
      score: evaluation.score.total,
      ao: evaluation.synthese.indicateurs.Ao,
      etoiles: evaluation.score.etoiles,
      pct_calculs_justes: evaluation.score.justesseRatio * 100,
      version_jeu: VERSION_JEU,
      badges_obtenus: "",
      nb_badges: 0,
      points_ao: evaluation.score.pointsAo,
      points_cout: evaluation.score.pointsCout,
      points_trs: null,
      points_calculs: null,
      points_bons: null,
      points_depassement: null,
      points_justesse: evaluation.score.pointsJustesse,
      note_sur_20: evaluation.score.note20,
      trs_pct: null,
      cout_global: null,
      cout_reference: null,
      oublis_consignation: "",
      rupture_critique: "",
      o_vib_achete: "",
    });
    expect(Object.keys(ligneSql(ligne!)).sort()).toEqual(
      [
        "ao",
        "badges_obtenus",
        "cout_global",
        "cout_reference",
        "oublis_consignation",
        "o_vib_achete",
        "rupture_critique",
        "etoiles",
        "id",
        "nb_badges",
        "niveau",
        "note_sur_20",
        "pct_calculs_justes",
        "points_ao",
        "points_bons",
        "points_calculs",
        "points_cout",
        "points_depassement",
        "points_justesse",
        "points_trs",
        "pseudo",
        "score",
        "seed",
        "trs_pct",
        "version_jeu",
      ].sort(),
    );
  });

  it("n'envoie rien tant que la partie n'est pas finie", () => {
    expect(resultatDepuisPartie(demarrer("2026", "camille"), ID_A)).toBeNull();
  });
});

describe("file hors ligne", () => {
  it("garde le score, le renvoie, et n'insère pas deux fois le même id", async () => {
    const stockage = stockageMemoire();
    const appels: string[] = [];
    const reponses: Array<ErreurEnvoi | null> = [
      { message: "Failed to fetch" },
      { message: "Failed to fetch" },
      { message: "Failed to fetch" },
      { message: "Failed to fetch" },
    ];
    const client = fauxClient(appels, reponses);

    expect(await deposerResultat(exemple(ID_A), client, stockage)).toBe("en_attente");
    expect(lireFile(stockage).map((ligne) => ligne.id)).toEqual([ID_A]);

    expect(await deposerResultat(exemple(ID_A), client, stockage)).toBe("en_attente");
    expect(lireFile(stockage)).toHaveLength(1);
    expect(appels).toEqual([ID_A, ID_A]);

    expect(await deposerResultat(exemple(ID_B), client, stockage)).toBe("en_attente");
    expect(lireFile(stockage).map((ligne) => ligne.id)).toEqual([ID_A, ID_B]);

    const renvoi = await renvoyerFile(client, stockage);
    expect(renvoi.envoyes.sort()).toEqual([ID_A, ID_B].sort());
    expect(renvoi.enAttente).toEqual([]);
    expect(lireFile(stockage)).toEqual([]);

    const avant = appels.length;
    const encore = await renvoyerFile(client, stockage);
    expect(encore.envoyes).toEqual([]);
    expect(appels).toHaveLength(avant);
    expect(await deposerResultat(exemple(ID_A), client, stockage)).toBe("envoye");
    expect(appels).toHaveLength(avant);
  });

  it("prend une clé déjà présente pour un envoi réussi", async () => {
    const stockage = stockageMemoire();
    const appels: string[] = [];
    const client = fauxClient(appels, [{ code: "23505", message: "duplicate key" }]);
    expect(await deposerResultat(exemple(ID_A), client, stockage)).toBe("envoye");
    expect(lireFile(stockage)).toEqual([]);
    expect(await deposerResultat(exemple(ID_A), client, stockage)).toBe("envoye");
    expect(appels).toEqual([ID_A]);
  });

  it("ne met pas en file un pseudo refusé", async () => {
    const stockage = stockageMemoire();
    const appels: string[] = [];
    const client = fauxClient(appels, []);
    const mauvaise = { ...exemple(ID_A), pseudo: "ab" };
    expect(await deposerResultat(mauvaise, client, stockage)).toBe("refuse");
    expect(lireFile(stockage)).toEqual([]);
    expect(appels).toEqual([]);
  });

  it("deux envois du même id en parallèle ne créent pas deux lignes", async () => {
    const stockage = stockageMemoire();
    let appels = 0;
    let relacher: (valeur: null) => void = () => undefined;
    const client: ClientResultats = {
      inserer: () =>
        new Promise((resolve) => {
          appels += 1;
          relacher = () => resolve(null);
        }),
    };
    const premier = deposerResultat(exemple(ID_A), client, stockage);
    const second = deposerResultat(exemple(ID_A), client, stockage);
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(appels).toBe(1);
    relacher(null);
    expect(await Promise.all([premier, second])).toEqual(["envoye", "envoye"]);
    expect(appels).toBe(1);
    expect(lireFile(stockage)).toEqual([]);
  });
});

function exemple(id: string): LigneResultat {
  return {
    id,
    pseudo: "camille",
    seed: "2026",
    niveau: 1,
    score: 87.5,
    ao: 92.5,
    etoiles: 2,
    pctCalculsJustes: 70,
    versionJeu: VERSION_JEU,
    badgesObtenus: "",
    nbBadges: 0,
    detail: {
      pointsAo: 40,
      pointsCout: 25,
      pointsTrs: null,
      pointsCalculs: null,
      pointsBons: null,
      pointsDepassement: null,
      pointsJustesse: 22.5,
      note20: 17.5,
      trsPct: null,
      coutGlobal: null,
      coutReference: null,
    },
    oublisConsignation: "",
    ruptureCritique: "",
    oVibAchete: "",
  };
}

function fauxClient(appels: string[], reponses: Array<ErreurEnvoi | null>): ClientResultats {
  return {
    async inserer(ligne) {
      appels.push(ligne.id);
      const prochaine = reponses.shift();
      return prochaine === undefined ? null : prochaine;
    },
  };
}
