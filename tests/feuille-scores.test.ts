import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { URL_ENVOI_SCORES, URL_TABLEUR_SCORES, VERSION_JEU } from "../src/online/config";
import { deposerResultat } from "../src/online/envoi";
import {
  MESSAGE_ECHEC_ENVOI,
  MESSAGE_SANS_ADRESSE,
  MESSAGE_SCORE_ENVOYE,
  clientFeuille,
  corpsEnvoi,
  messageApresEnvoi,
  requeteEnvoi,
  urlEnvoiUtilisable,
  urlTableurUtilisable,
} from "../src/online/feuille";
import { lireFile } from "../src/online/file";
import { type LigneResultat } from "../src/online/ligne";
import { meilleuresNotes, type LigneScore } from "../src/online/meilleur";
import { LETTRES, pseudoValide } from "../src/online/pseudo";
import { stockageMemoire } from "../src/online/stockage";
import { htmlProf } from "../src/prof/page";

const ID_A = "11111111-1111-4111-8111-111111111111";
const URL_EXEC = "https://script.google.com/macros/s/abc/exec";
const URL_SHEET = "https://docs.google.com/spreadsheets/d/abc/edit";

describe("message envoyé", () => {
  it("construit le JSON text/plain avec exactement les champs déjà envoyés", () => {
    const corps = corpsEnvoi(exemple(ID_A));
    expect(JSON.parse(corps)).toEqual({
      id: ID_A,
      pseudo: "camille",
      seed: "2026",
      niveau: 1,
      score: 87.5,
      ao: 92.5,
      etoiles: 2,
      pct_calculs_justes: 70,
      version_jeu: VERSION_JEU,
      badges_obtenus: "",
      nb_badges: 0,
      points_ao: 40,
      points_cout: 25,
      points_trs: null,
      points_calculs: null,
      points_bons: null,
      points_depassement: null,
      points_justesse: 22.5,
      note_sur_20: 17.5,
      trs_pct: null,
      cout_global: null,
      cout_reference: null,
      oublis_consignation: "",
      rupture_critique: "",
      o_vib_achete: "",
    });
    expect(corps).not.toContain("created_at");
    expect(corps).not.toContain("tentative");
    expect(corps).not.toContain("groupe");
    expect(corps).not.toContain("classe");
  });

  it("prépare un POST text/plain en no-cors, et rien si l'adresse est vide", () => {
    expect(requeteEnvoi("", exemple(ID_A))).toBeNull();
    expect(requeteEnvoi("   ", exemple(ID_A))).toBeNull();
    expect(requeteEnvoi("https://docs.google.com/spreadsheets/d/abc/edit", exemple(ID_A))).toBeNull();
    expect(requeteEnvoi(URL_EXEC, exemple(ID_A))).toEqual({
      url: URL_EXEC,
      method: "POST",
      mode: "no-cors",
      headers: { "Content-Type": "text/plain" },
      body: corpsEnvoi(exemple(ID_A)),
      keepalive: true,
    });
  });

  it("envoie sans lire la réponse, et garde la ligne si le réseau échoue", async () => {
    const stockage = stockageMemoire();
    const appels: Array<{ url: string; init: RequestInit }> = [];
    const client = clientFeuille(URL_EXEC, async (url, init) => {
      appels.push({ url, init });
      return { ok: false, secret: "ne pas lire" };
    });
    expect(await deposerResultat(exemple(ID_A), client, stockage)).toBe("envoye");
    expect(appels).toHaveLength(1);
    expect(appels[0]?.init.method).toBe("POST");
    expect(appels[0]?.init.mode).toBe("no-cors");
    expect(appels[0]?.init.headers).toEqual({ "Content-Type": "text/plain" });
    expect(JSON.parse(String(appels[0]?.init.body))).toMatchObject({ pseudo: "camille", score: 87.5 });
    expect(lireFile(stockage)).toEqual([]);
    expect(messageApresEnvoi("envoye", URL_EXEC)).toBe(MESSAGE_SCORE_ENVOYE);

    const echec = stockageMemoire();
    const clientEchec = clientFeuille(URL_EXEC, async () => {
      throw new Error("Failed to fetch");
    });
    expect(await deposerResultat(exemple(ID_A), clientEchec, echec)).toBe("en_attente");
    expect(lireFile(echec).map((ligne) => ligne.id)).toEqual([ID_A]);
    expect(messageApresEnvoi("en_attente", URL_EXEC)).toBe(MESSAGE_ECHEC_ENVOI);
    expect(MESSAGE_ECHEC_ENVOI).toContain("CSV");
  });
});

describe("adresse vide", () => {
  it("ne contacte pas le réseau, garde le score et affiche un message calme", async () => {
    const stockage = stockageMemoire();
    let appels = 0;
    const client = clientFeuille("", async () => {
      appels += 1;
    });
    expect(await deposerResultat(exemple(ID_A), client, stockage)).toBe("en_attente");
    expect(appels).toBe(0);
    expect(lireFile(stockage)).toHaveLength(1);
    expect(messageApresEnvoi("en_attente", "")).toBe(MESSAGE_SANS_ADRESSE);
    expect(MESSAGE_SANS_ADRESSE).toContain("CSV");
    expect(MESSAGE_SANS_ADRESSE.toLowerCase()).not.toContain("erreur");
  });

  it("explique sur la page prof comment renseigner le tableur, sans bouton ni connexion", () => {
    const html = htmlProf("", "/jeu-maintenance-bts/");
    expect(html).toContain("pas renseignée");
    expect(html).toContain("src/online/config.ts");
    expect(html).toContain("URL_TABLEUR_SCORES");
    expect(html).toContain("ligne 14");
    expect(html).not.toContain("bouton-tableur");
    expect(html).not.toContain("Se connecter");
    expect(html).not.toContain("Mot de passe");
    expect(html.toLowerCase()).not.toContain("supabase");
  });

  it("affiche le bouton vers le tableur quand l'adresse est renseignée", () => {
    const html = htmlProf(`${URL_SHEET}?usp=sharing&foo=1`, "/jeu-maintenance-bts/");
    expect(html).toContain(">Ouvrir le tableur des scores</a>");
    expect(html).toContain("onglet Scores");
    expect(html).toContain("Meilleur score");
    expect(html).toContain(`href="${URL_SHEET}?usp=sharing&amp;foo=1"`);
    expect(html).toContain('href="/jeu-maintenance-bts/"');
    expect(htmlProf("https://script.google.com/macros/s/abc/exec")).not.toContain("bouton-tableur");
  });
});

describe("meilleure des deux premières tentatives", () => {
  it("garde le plus haut score des tentatives 1 et 2, et ignore la suite", () => {
    const notes = meilleuresNotes([
      ligne({ id: "a1", tentative: 1, score: 40 }),
      ligne({ id: "a2", tentative: 2, score: 80, etoiles: 2 }),
      ligne({ id: "a3", tentative: 3, score: 99, etoiles: 3 }),
    ]);
    expect(notes).toHaveLength(1);
    expect(notes[0]).toMatchObject({ id: "a2", score: 80, tentative: 2, tentativesRecues: 3 });
  });

  it("garde la tentative la plus ancienne quand les scores sont égaux", () => {
    const notes = meilleuresNotes([
      ligne({ id: "a2", tentative: 2, score: 80 }),
      ligne({ id: "a1", tentative: 1, score: 80 }),
    ]);
    expect(notes[0]).toMatchObject({ id: "a1", tentative: 1 });
  });

  it("retient une seule tentative, et rien si seules les tentatives 3 et plus existent", () => {
    expect(meilleuresNotes([ligne({ id: "seul", tentative: 1, score: 10 })])[0]).toMatchObject({ id: "seul" });
    expect(meilleuresNotes([ligne({ id: "tard", tentative: 3, score: 100 })])).toEqual([]);
    expect(
      meilleuresNotes([
        ligne({ id: "t2", tentative: 2, score: 30 }),
        ligne({ id: "t3", tentative: 3, score: 90 }),
      ])[0],
    ).toMatchObject({ id: "t2", tentativesRecues: 2 });
  });

  it("fait une ligne par élève et par niveau", () => {
    const notes = meilleuresNotes([
      ligne({ id: "z2", pseudo: "Zoé L.", niveau: 2, tentative: 1, score: 50 }),
      ligne({ id: "a2", pseudo: "Anna P.", niveau: 2, tentative: 1, score: 60 }),
      ligne({ id: "a1", pseudo: "Anna P.", niveau: 1, tentative: 1, score: 70 }),
    ]);
    expect(notes.map((note) => `${note.pseudo} n${note.niveau}`)).toEqual(["Anna P. n1", "Anna P. n2", "Zoé L. n2"]);
  });
});

describe("configuration et script", () => {
  it("place les adresses aux lignes indiquées au professeur", () => {
    const lignes = readFileSync(new URL("../src/online/config.ts", import.meta.url), "utf8").split("\n");
    expect(lignes[10]).toBe(`export const URL_ENVOI_SCORES = "${URL_ENVOI_SCORES}";`);
    expect(lignes[13]).toBe(`export const URL_TABLEUR_SCORES = "${URL_TABLEUR_SCORES}";`);
    expect(urlEnvoiUtilisable(URL_ENVOI_SCORES)).toBe(true);
    expect(urlTableurUtilisable(URL_TABLEUR_SCORES)).toBe(true);
    expect(htmlProf(URL_TABLEUR_SCORES)).toContain(">Ouvrir le tableur des scores</a>");
    const doc = readFileSync(new URL("../docs/google-sheets.md", import.meta.url), "utf8");
    expect(doc).toContain("src/online/config.ts");
    expect(doc).toContain("ligne 11");
    expect(doc).toContain("ligne 14");
    expect(doc).toContain("sroddier@gmail.com");
    expect(doc).toContain("Tout le monde");
    expect(doc).not.toContain("sb_publishable_");
  });

  it("retire Supabase du jeu et ne publie pas les scores", () => {
    expect(existsSync(new URL("../src/online/supabase.ts", import.meta.url))).toBe(false);
    const paquet = readFileSync(new URL("../package.json", import.meta.url), "utf8");
    expect(paquet).not.toContain("@supabase/supabase-js");
    const sources = lireTextes(fileURLToPath(new URL("../src", import.meta.url)));
    expect(sources.join("\n")).not.toContain("sb_publishable_");
    expect(sources.join("\n")).not.toContain("supabase.co");

    const script = readFileSync(new URL("../apps-script/Code.gs", import.meta.url), "utf8");
    expect(script).toContain("LockService.getScriptLock");
    const doget = script.slice(script.indexOf("function doGet"));
    const fin = doget.indexOf("\nfunction ", 1);
    const corps = fin === -1 ? doget : doget.slice(0, fin);
    expect(corps).not.toContain("getValues");
    expect(corps).not.toContain("getDataRange");
    expect(corps).toContain("Elle ne les affiche pas");
    expect(script).toContain("liste[j].tentative === 1 || liste[j].tentative === 2");
    expect(script).toContain("if (premieres[k].score > meilleure.score) meilleure = premieres[k];");

    const enTetes = script.slice(script.indexOf("var ENTETES_SCORES"), script.indexOf("var ENTETES_MEILLEUR"));
    let position = -1;
    for (const nom of [
      "Date",
      "Prénom",
      "Niveau",
      "Version du jeu",
      "Tentative",
      "Score",
      "Étoiles",
      "Ao",
      "Graine",
      "% calculs justes",
      "Identifiant",
      "Badges obtenus",
      "Nombre de badges",
      "Points Ao",
      "Points coût",
      "Points TRS",
      "Points calculs",
      "Points bons de commande",
      "Points dépassement",
      "Points justesse",
      "Note /20",
      "TRS %",
      "Coût global (€)",
      "Coût de référence (€)",
      "Oublis consignation",
      "Rupture critique",
      "O-VIB acheté",
    ]) {
      const ici = enTetes.indexOf(`"${nom}"`);
      expect(ici).toBeGreaterThan(position);
      position = ici;
    }
  });

  it("revérifie le prénom avec la même liste de lettres que le jeu", () => {
    const script = readFileSync(new URL("../apps-script/Code.gs", import.meta.url), "utf8");
    const trouve = script.match(/var LETTRES = "([^"]+)"/);
    expect(trouve?.[1]).toBe(LETTRES);
    const lettres = trouve?.[1] ?? "";
    const forme = new RegExp(`^[0-9${lettres} _.\\-]+$`);
    const uneLettre = new RegExp(`[${lettres}]`);
    const commeLeScript = (pseudo: string) =>
      pseudo.length >= 3 && pseudo.length <= 20 && pseudo === pseudo.trim() && forme.test(pseudo) && uneLettre.test(pseudo);
    for (const nom of ["Karim B.", "Zoé L.", "Jean-Luc M.", "élève_2", "ab", "L'élève", "...", "a".repeat(21)]) {
      expect(commeLeScript(nom)).toBe(pseudoValide(nom));
    }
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
    detail: detailNiveau1Exemple(),
    oublisConsignation: "",
    ruptureCritique: "",
    oVibAchete: "",
  };
}

function detailNiveau1Exemple() {
  return {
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
  };
}

function ligne(partiel: Partial<LigneScore> & Pick<LigneScore, "id" | "tentative" | "score">): LigneScore {
  return {
    pseudo: "camille",
    niveau: 1,
    etoiles: 1,
    ao: 90,
    date: "2026-03-16T00:30:00",
    seed: "2026",
    pctCalculsJustes: 70,
    versionJeu: VERSION_JEU,
    ...partiel,
  };
}

function lireTextes(dossier: string): string[] {
  const textes: string[] = [];
  for (const nom of readdirSync(dossier)) {
    const chemin = join(dossier, nom);
    if (statSync(chemin).isDirectory()) textes.push(...lireTextes(chemin));
    else if (/\.(ts|css|html)$/.test(nom)) textes.push(readFileSync(chemin, "utf8"));
  }
  return textes;
}
