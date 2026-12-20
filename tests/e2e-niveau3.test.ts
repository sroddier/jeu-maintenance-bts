import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { resultatDepuisPartie } from "../src/online/depuis-partie";
import { resultatDepuisPartieN3 } from "../src/online/depuis-partie-n3";
import { corpsEnvoi } from "../src/online/feuille";
import { ligneSql, ligneValide, type LigneResultat } from "../src/online/ligne";
import { VERSION_JEU } from "../src/online/config";
import { jouer, politiqueReference } from "../src/sim/partie";
import { evaluerNiveau2, jouerNiveau2, politiqueReferenceN2 } from "../src/sim/partie-niveau2";
import { demandesPourPlafond } from "../src/sim/niveau2-regles";
import {
  evaluerNiveau3,
  jouerNiveau3,
  politiqueReferenceN3,
  type DecisionN3,
  type PartieN3,
} from "../src/sim/partie-niveau3";
import { pcCorrige, PIECES_CRITIQUES_N3, quantiteStockN3 } from "../src/sim/stock-n3";
import { estPieceCritiqueN3 } from "../src/sim/stock-n3";

const ID_N3 = "11111111-1111-4111-8111-111111111111";
const script = readFileSync(new URL("../apps-script/Code.gs", import.meta.url), "utf8");

describe("e2e niveau 3", () => {
  it("joue 8 semaines : O-VIB S1, PC, rondes, consignations, REM-M3 samedi, bilan /100 et note /20", () => {
    const partie = jouerNiveau3("2026", politiqueReferenceN3);
    const evaluation = evaluerNiveau3(partie);
    expect(partie.phase).toBe("termine");
    expect(partie.tour).toBe(8);
    expect(partie.budget.oVibAchete).toBe(true);
    expect(partie.surveillanceOVib).toBe(true);
    expect(partie.pcParRef["P-REM-01"]).toBe(pcCorrige("P-REM-01"));
    for (const ref of PIECES_CRITIQUES_N3) expect(partie.pcParRef[ref]).toBe(pcCorrige(ref));
    expect(partie.vibratoire.courbe.filter((point) => !point.oubliee)).toHaveLength(8);
    expect(partie.consignation.consignationsFaites).toBeGreaterThan(0);
    expect(partie.consignation.journal.some((ligne) => ligne.motif === "validee")).toBe(true);
    expect(partie.vibratoire.interventionFaite).toBe(true);
    const samedi = partie.evenements.find((ev) => ev.id_mode_defaillance === "REM-M3" && ev.hors_temps_ouverture);
    expect(samedi?.duree_arret_totale_h).toBe(0);
    expect(samedi?.cout_main_oeuvre_eur).toBeGreaterThanOrEqual(1_100);
    expect(partie.bilansClos).toHaveLength(8);
    expect(evaluation.score.total).toBeGreaterThan(0);
    expect(evaluation.score.total).toBeLessThanOrEqual(100);
    expect(evaluation.score.note20).toBeGreaterThan(0);
    expect(evaluation.score.note20).toBeLessThanOrEqual(20);
    expect(evaluation.score.passage).toBe(true);
    expect(partie.ruptureNonExcusee).toBe(false);
    const ligne = resultatDepuisPartieN3(partie, ID_N3);
    expect(ligne).not.toBeNull();
    expect(ligneValide(ligne!)).toBe(true);
    expect(ligneSql(ligne!).rupture_critique).toBe("non");
    expect(ligneSql(ligne!).o_vib_achete).toBe("oui");
  });

  it("arrête immédiatement la partie si une pièce critique manque sans garde-fou", () => {
    const partie = jouerNiveau3("5", politiqueSansReapproCritique);
    expect(partie.phase).toBe("termine");
    expect(partie.tour).toBeLessThan(8);
    expect(partie.ruptureNonExcusee).toBe(true);
    expect(partie.dernierVerdict?.arretImmediat).toBe(true);
    expect(partie.dernierVerdict?.excusee).toBe(false);
    const evaluation = evaluerNiveau3(partie);
    expect(evaluation.score.passage).toBe(false);
    const ligne = resultatDepuisPartieN3(partie, ID_N3);
    expect(ligne).not.toBeNull();
    expect(ligneSql(ligne!).rupture_critique).toBe("oui");
    expect(ligneSql(ligne!).o_vib_achete).toBe("oui");
  });

  it("excuse la rupture E03/E04 si le PC est au corrigé et la commande part dès stock ≤ PC", () => {
    const partie = jouerNiveau3("14", politiqueStockCritique);
    expect(partie.rupturesExcusees).toBeGreaterThan(0);
    expect(partie.ruptureNonExcusee).toBe(false);
    expect(partie.dernierVerdict?.excusee).toBe(true);
    expect(partie.dernierVerdict?.gardeFou).toBe(3);
    expect(partie.pcParRef["P-CON-02"]).toBe(pcCorrige("P-CON-02"));
    expect(partie.commandeDesAlerte["P-CON-02"]).toBe(true);
    expect(partie.e03Vu || partie.e04Vu).toBe(true);
    expect(partie.phase).toBe("termine");
    expect(partie.tour).toBe(8);
    const evaluation = evaluerNiveau3(partie);
    expect(evaluation.score.passage).toBe(true);
    expect(evaluation.score.note20).toBeGreaterThan(0);
  });

  it("envoie les 3 colonnes N3 et laisse N1/N2 vides", () => {
    const n3 = jouerNiveau3("2026", politiqueReferenceN3);
    const ligneN3 = resultatDepuisPartieN3(n3, ID_N3);
    expect(ligneN3).not.toBeNull();
    const payloadN3 = JSON.parse(corpsEnvoi(ligneN3!)) as Record<string, unknown>;
    expect(payloadN3.oublis_consignation).toBe(0);
    expect(payloadN3.rupture_critique).toBe("non");
    expect(payloadN3.o_vib_achete).toBe("oui");
    expect(payloadN3.niveau).toBe(3);
    expect(payloadN3.points_justesse).toBe(evaluerNiveau3(n3).score.pointsJustesse);
    expect(payloadN3.note_sur_20).toBe(evaluerNiveau3(n3).score.note20);

    const n1 = jouer("2026", politiqueReference);
    const ligneN1 = resultatDepuisPartie(n1, ID_N3);
    expect(ligneN1).not.toBeNull();
    const payloadN1 = JSON.parse(corpsEnvoi(ligneN1!)) as Record<string, unknown>;
    expect(payloadN1.oublis_consignation).toBe("");
    expect(payloadN1.rupture_critique).toBe("");
    expect(payloadN1.o_vib_achete).toBe("");
    expect(payloadN1.niveau).toBe(1);

    const n2 = jouerNiveau2("2026", politiqueReferenceN2);
    const evaluationN2 = evaluerNiveau2(n2);
    const ligneN2: LigneResultat = {
      id: ID_N3,
      pseudo: "simulation",
      seed: "2026",
      niveau: 2,
      score: evaluationN2.score.total,
      ao: evaluationN2.photo.parMachine.REM?.Ao ?? 0,
      etoiles: evaluationN2.score.etoiles,
      pctCalculsJustes: evaluationN2.score.justesseCalculs * 100,
      versionJeu: VERSION_JEU,
      badgesObtenus: "",
      nbBadges: 0,
      detail: {
        pointsAo: evaluationN2.score.pointsAo,
        pointsCout: evaluationN2.score.pointsCout,
        pointsTrs: evaluationN2.score.pointsTrs,
        pointsCalculs: evaluationN2.score.pointsCalculs,
        pointsBons: evaluationN2.score.pointsBon,
        pointsDepassement: evaluationN2.score.pointsDepassement,
        pointsJustesse: null,
        note20: evaluationN2.score.note20,
        trsPct: evaluationN2.photo.trs,
        coutGlobal: evaluationN2.coutGlobal,
        coutReference: evaluationN2.coutReference,
      },
      oublisConsignation: "",
      ruptureCritique: "",
      oVibAchete: "",
    };
    expect(ligneValide(ligneN2)).toBe(true);
    const payloadN2 = JSON.parse(corpsEnvoi(ligneN2)) as Record<string, unknown>;
    expect(payloadN2.oublis_consignation).toBe("");
    expect(payloadN2.rupture_critique).toBe("");
    expect(payloadN2.o_vib_achete).toBe("");
  });

  it("ajoute les 3 colonnes dans Code.gs et n'ouvre pas les scores en lecture", () => {
    expect(script).toContain('"Oublis consignation"');
    expect(script).toContain('"Rupture critique"');
    expect(script).toContain('"O-VIB acheté"');
    expect(script).toContain("oublis_consignation");
    expect(script).toContain("rupture_critique");
    expect(script).toContain("o_vib_achete");
    expect(script).toContain("ENTETES_SCORES_DETAIL");
    expect(script).toContain("ENTETES_MEILLEUR_DETAIL");
    expect(script).toContain("function doPost(");
    const doget = script.slice(script.indexOf("function doGet"));
    const fin = doget.indexOf("\nfunction ", 1);
    const corps = fin === -1 ? doget : doget.slice(0, fin);
    expect(corps).not.toContain("getValues");
    expect(corps).not.toContain("getDataRange");
    expect(corps).toContain("Elle ne les affiche pas");
    const valider = extraire("validerLigne", [
      "uuidValide",
      "pseudoValide",
      "seedValide",
      "entierDans",
      "nombreDansBornes",
      "validerBadges",
      "validerDetail",
      "validerN3",
      "celluleOublis",
      "celluleOuiNon",
    ]) as (data: object) => { oublisConsignation: number | ""; ruptureCritique: string; oVibAchete: string } | null;
    const base = {
      id: ID_N3,
      pseudo: "camille",
      seed: "2026",
      niveau: 3,
      score: 80,
      ao: 90,
      etoiles: 2,
      pct_calculs_justes: 70,
      version_jeu: "0.1.0",
      badges_obtenus: "F9, Pilote",
      nb_badges: 2,
    };
    expect(valider(base)).toMatchObject({ oublisConsignation: "", ruptureCritique: "", oVibAchete: "" });
    expect(
      valider({
        ...base,
        oublis_consignation: 2,
        rupture_critique: "oui",
        o_vib_achete: "non",
      }),
    ).toMatchObject({ oublisConsignation: 2, ruptureCritique: "oui", oVibAchete: "non" });
    expect(valider({ ...base, rupture_critique: "peut-etre" })).toBeNull();
  });
});

function politiqueSansReapproCritique(p: PartieN3): DecisionN3 {
  const base = politiqueReferenceN3(p);
  if (p.phase === "planifier" && base.type === "planning") {
    const commandes = base.commandes.filter((ligne) => !estPieceCritiqueN3(ligne.ref) || (p.tour === 1 && ligne.ref === "P-REM-03"));
    return { ...base, commandes, demandes: demandesPourPlafond(p.budget.cumulPiecesEur, commandes) };
  }
  if (p.phase === "intervenir" && base.type === "intervention" && p.panne) {
    return { type: "intervention", choix: { ...base.choix, approvisionnement: "stock", demandes: [] } };
  }
  return base;
}

function politiqueStockCritique(p: PartieN3): DecisionN3 {
  const base = politiqueReferenceN3(p);
  if (p.phase === "intervenir" && base.type === "intervention" && p.panne) {
    const critiqueManque = p.panne.pieces.some(
      (piece) => estPieceCritiqueN3(piece.ref) && quantiteStockN3(p.stock, piece.ref) < piece.quantite,
    );
    const assez = p.panne.pieces.every((piece) => quantiteStockN3(p.stock, piece.ref) >= piece.quantite);
    if (critiqueManque || assez || p.panne.pieces.length === 0) {
      return { type: "intervention", choix: { ...base.choix, approvisionnement: "stock", demandes: [] } };
    }
  }
  return base;
}

function extraire(nom: string, voisines: readonly string[]): unknown {
  const morceaux = [texteFonction(script, nom), ...voisines.map((autre) => texteFonction(script, autre))];
  const prelude = `
    var LETTRES = ${JSON.stringify(script.match(/var LETTRES = "([^"]+)"/)?.[1] ?? "")};
    var PSEUDO_OK = new RegExp("^[0-9" + LETTRES + " _.\\\\-]+$");
    var PSEUDO_LETTRE = new RegExp("[" + LETTRES + "]");
    var UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
    var VERSION_OK = /^[0-9A-Za-z.+_-]{1,32}$/;
  `;
  return new Function(`${prelude}\n${morceaux.join("\n")}\nreturn ${nom};`)();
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
