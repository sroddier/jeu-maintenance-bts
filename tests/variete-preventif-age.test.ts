import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { AGE_USURE_MAX_H, AGE_USURE_MIN_H, estOrganeUsureMeca, organesUsureMeca, remplacementSystematiqueAutorise } from "../src/sim/age-usure-n2";
import { tirageRenouvellement, tirageVieConditionnelle } from "../src/sim/fiabilite";
import { calculerScoreNiveau2, NIVEAU_2 } from "../src/sim/niveau2-regles";
import { jouer, politiqueReference } from "../src/sim/partie";
import {
  appliquerNiveau2,
  coutGlobalNote,
  demarrerNiveau2,
  evaluerNiveau2,
  executerPreventifSamedi,
  jouerNiveau2,
  politiqueReferenceN2,
  quantiteStockN2,
  restaurerPartieN2,
  rejouerNiveau2,
  type PartieN2,
} from "../src/sim/partie-niveau2";
import { pieceParRef, usine } from "../src/sim/usine";
import {
  ACTIONS_PREVENTIVES,
  TAUX_SAMEDI_EUR_H,
  TACHES_HEBDO,
  actionParId,
  coutMainOeuvreSamedi,
  coutSousTraitanceArbitrage,
  tacheDuTour,
  technicienPreventif,
} from "../src/sim/variete-n2";

const EMPREINTE_USINE = "cda63c667a2671888ee014c7631375b035c3ed6879df1a8e34eb6d74bc310d14";

function modeDe(id: string) {
  const mode = usine.equipements.flatMap((eq) => eq.modes).find((item) => item.id_mode === id);
  if (!mode) throw new Error(id);
  return mode;
}

function jusquA(tour: number, phase: PartieN2["phase"], seed = "2026"): PartieN2 {
  let p = demarrerNiveau2(seed, "Nora L.");
  let garde = 0;
  while ((p.tour < tour || p.phase !== phase) && p.phase !== "termine" && garde < 800) {
    p = appliquerNiveau2(p, politiqueReferenceN2(p));
    if (p.erreur) throw new Error(p.erreur);
    garde += 1;
  }
  return p;
}

describe("variété hebdomadaire", () => {
  it("pose une tâche courte de S2 à S8, et rien en semaine 1", () => {
    expect(tacheDuTour(1)).toBeNull();
    expect(TACHES_HEBDO.map((tache) => [tache.tour, tache.id, tache.reference])).toEqual([
      [2, "arbitrage-prod", "production"],
      [3, "preventif", "aucune"],
      [4, "diagnostic", "FAR-M2"],
      [5, "arbitrage-tactique", "reaffecter"],
      [6, "arbitrage-stock", "attendre"],
      [7, "diagnostic-elec", "CON-M1"],
      [8, "synthese", "usure-meca"],
    ]);
    for (const tache of TACHES_HEBDO) {
      expect(tache.choix.map((choix) => choix.id)).toContain(tache.reference);
      expect(new Set(tache.choix.map((choix) => choix.id)).size).toBe(tache.choix.length);
      expect(tache.enonce.length).toBeGreaterThan(40);
    }
    expect(tacheDuTour(4)?.choix.find((choix) => choix.juste)?.id).toBe("FAR-M2");
    expect(tacheDuTour(7)?.choix.find((choix) => choix.juste)?.id).toBe("CON-M1");
  });

  it("enregistre les arbitrages de référence, refuse un second choix, et n'alourdit pas la semaine 1", () => {
    const partie = jouerNiveau2("2026", politiqueReferenceN2);
    expect(partie.arbitrages.map((item) => item.tour)).toEqual([2, 3, 4, 5, 6, 7, 8]);
    expect(partie.arbitrages.map((item) => item.choix)).toEqual([
      "production",
      "aucune",
      "FAR-M2",
      "reaffecter",
      "attendre",
      "CON-M1",
      "usure-meca",
    ]);
    expect(partie.journal.filter((decision) => decision.type === "arbitrage")).toHaveLength(7);
    expect(partie.preventifs).toEqual([]);
    expect(partie.phase).toBe("termine");

    let semaine1 = demarrerNiveau2("2026", "Nora L.");
    semaine1 = appliquerNiveau2(semaine1, { type: "goulot", equipement: "REM" });
    expect(semaine1.phase).toBe("planifier");
    semaine1 = appliquerNiveau2(semaine1, { type: "arbitrage", choix: "production" });
    expect(semaine1.erreur).toMatch(/Pas d'arbitrage/);
    expect(semaine1.arbitrages).toEqual([]);

    let semaine2 = jusquA(2, "planifier");
    expect(semaine2.tour).toBe(2);
    expect(semaine2.arbitrages.some((item) => item.tour === 2)).toBe(false);
    const age = semaine2.age["BOU-M1"] ?? 0;
    const bloque = appliquerNiveau2(semaine2, { type: "planning", commandes: [], demandes: [] });
    expect(bloque.erreur).toMatch(/tâche de la semaine/);
    semaine2 = appliquerNiveau2(semaine2, { type: "arbitrage", choix: "maintenance" });
    expect(semaine2.erreur).toBeNull();
    expect(semaine2.age["BOU-M1"]).toBeCloseTo(Math.max(modeDe("BOU-M1").gamma_h, age - 80), 4);
    expect(semaine2.enveloppeEur).toBe(jusquA(2, "planifier").enveloppeEur);
    const doublon = appliquerNiveau2(semaine2, { type: "arbitrage", choix: "production" });
    expect(doublon.erreur).toMatch(/déjà choisi/);
  });

  it("fait sous-traiter dans l'enveloppe hors plafond, dépanner sans pièce, et commander si le plafond tient", () => {
    let tactique = jusquA(5, "planifier");
    const enveloppe = tactique.enveloppeEur;
    const plafond = tactique.cumulPiecesEur;
    tactique = appliquerNiveau2(tactique, { type: "arbitrage", choix: "sous-traiter" });
    expect(tactique.erreur).toBeNull();
    expect(tactique.enveloppeEur - enveloppe).toBeCloseTo(coutSousTraitanceArbitrage(1), 2);
    expect(tactique.cumulPiecesEur).toBe(plafond);
    expect(tactique.evenements.at(-1)?.type_maintenance).toBe("controle_sous_traite");
    expect(tactique.evenements.at(-1)?.cout_sous_traitance_eur).toBeCloseTo(coutSousTraitanceArbitrage(1), 2);

    let depannage = jusquA(5, "planifier", "depannage");
    const age = depannage.age["BOU-M1"] ?? 0;
    depannage = appliquerNiveau2(depannage, { type: "arbitrage", choix: "depanner" });
    expect(depannage.prochainAge["BOU-M1"]).toBeLessThanOrEqual(age + 40 + 1e-6);
    expect(depannage.enveloppeEur).toBe(jusquA(5, "planifier", "depannage").enveloppeEur);

    let stock = jusquA(6, "planifier", "stock-ok");
    stock.cumulPiecesEur = 0;
    stock.enveloppeEur = 0;
    stock = appliquerNiveau2(stock, { type: "arbitrage", choix: "standard" });
    expect(stock.commandes.some((commande) => commande.ref === "P-FAR-02" && commande.delai === "standard")).toBe(true);
    expect(stock.cumulPiecesEur).toBe(150);

    let bloque = jusquA(6, "planifier", "stock-bloque");
    bloque.cumulPiecesEur = 6900;
    bloque = appliquerNiveau2(bloque, { type: "arbitrage", choix: "express" });
    expect(bloque.commandes.some((commande) => commande.ref === "P-FAR-02")).toBe(false);
    expect(bloque.cumulPiecesEur).toBe(6900);
    expect(bloque.notesDepassement).toEqual([]);
    expect(bloque.recit.at(-1)?.texte ?? "").toMatch(/plafond/);
  });
});

describe("préventif samedi", () => {
  it("décrit les cinq actions, la main-d'œuvre à 50 €/h et l'habilitation BR", () => {
    expect(TAUX_SAMEDI_EUR_H).toBe(50);
    expect(TAUX_SAMEDI_EUR_H).toBe(usine.couts.taux_main_oeuvre_heures_sup_eur_par_h);
    expect(ACTIONS_PREVENTIVES.map((action) => [action.id, action.dureeH, action.domaine, action.coutPiecesEur, action.piece])).toEqual([
      ["lame-far-m2", 1, "mecanique", 150, "P-FAR-02"],
      ["couple-bou-m1", 2, "mecanique", 0, null],
      ["ronde-meca", 2, "mecanique", 0, null],
      ["visite-elec", 1.5, "electrique", 0, null],
      ["brosse-eti-m2", 1.5, "mecanique", 120, "P-ETI-02"],
    ]);
    expect(pieceParRef("P-FAR-02").prix_unitaire_eur).toBe(150);
    expect(pieceParRef("P-ETI-02").prix_unitaire_eur).toBe(120);
    expect(coutMainOeuvreSamedi(1)).toBe(50);
    expect(coutMainOeuvreSamedi(2)).toBe(100);
    expect(coutMainOeuvreSamedi(1.5)).toBe(75);
    expect(technicienPreventif(actionParId("visite-elec")!, null)).toBe("sofia");
    expect(technicienPreventif(actionParId("visite-elec")!, "sofia")).toBeNull();
    expect(technicienPreventif(actionParId("lame-far-m2")!, "lucas")).toBe("wissam");
    expect(technicienPreventif(actionParId("lame-far-m2")!, null)).toBe("lucas");
    for (const action of ACTIONS_PREVENTIVES) {
      for (const modeId of action.remplacements) {
        expect(remplacementSystematiqueAutorise(modeDe(modeId))).toBe(true);
      }
    }
  });

  it("impute les pièces au plafond et à l'enveloppe, et laisse la main-d'œuvre dehors", () => {
    const depart = demarrerNiveau2("2026", "Nora L.");
    depart.preventifChoisi = "lame-far-m2";
    depart.cumulPiecesEur = 1000;
    depart.enveloppeEur = 2000;
    const fait = executerPreventifSamedi(depart);
    expect(fait.cumulPiecesEur).toBe(1150);
    expect(fait.enveloppeEur).toBe(2150);
    expect(fait.age["FAR-M2"]).toBe(0);
    expect(fait.prochainAge["FAR-M2"]).toBeGreaterThan(modeDe("FAR-M2").gamma_h);
    expect(quantiteStockN2(fait, "P-FAR-02")).toBe(quantiteStockN2(depart, "P-FAR-02") - 1);
    const evenement = fait.evenements.at(-1);
    expect(evenement?.type_maintenance).toBe("preventive_systematique");
    expect(evenement?.cout_pieces_eur).toBe(150);
    expect(evenement?.cout_main_oeuvre_eur).toBe(50);
    expect(evenement?.cout_total_eur).toBe(200);
    expect(evenement?.nb_techniciens).toBe(1);
    expect(evenement?.hors_temps_ouverture).toBe(true);
    expect(fait.preventifs).toEqual([{ tour: 1, actionId: "lame-far-m2", technicienId: "lucas", realise: true, motif: null }]);

    const brosse = demarrerNiveau2("brosse", "Nora L.");
    brosse.preventifChoisi = "brosse-eti-m2";
    const apresBrosse = executerPreventifSamedi(brosse);
    expect(apresBrosse.enveloppeEur).toBe(120);
    expect(apresBrosse.cumulPiecesEur).toBe(120);
    expect(apresBrosse.evenements.at(-1)?.cout_main_oeuvre_eur).toBe(75);
    expect(apresBrosse.age["ETI-M2"]).toBe(0);
  });

  it("refuse le samedi si la pièce manque, si le plafond ou l'enveloppe cède, ou si Sofia est absente", () => {
    const sansStock = demarrerNiveau2("2026", "Nora L.");
    for (const lot of sansStock.stock) if (lot.ref === "P-FAR-02") lot.qte = 0;
    const age = sansStock.age["FAR-M2"];
    sansStock.preventifChoisi = "lame-far-m2";
    const manque = executerPreventifSamedi(sansStock);
    expect(manque.cumulPiecesEur).toBe(0);
    expect(manque.enveloppeEur).toBe(0);
    expect(manque.age["FAR-M2"]).toBe(age);
    expect(manque.preventifs[0]?.realise).toBe(false);
    expect(manque.recit.at(-1)?.texte ?? "").toMatch(/pas en stock/);

    const plafond = demarrerNiveau2("2026", "Nora L.");
    plafond.cumulPiecesEur = 6900;
    plafond.preventifChoisi = "lame-far-m2";
    const tropPieces = executerPreventifSamedi(plafond);
    expect(tropPieces.cumulPiecesEur).toBe(6900);
    expect(tropPieces.enveloppeEur).toBe(0);
    expect(tropPieces.age["FAR-M2"]).toBe(plafond.age["FAR-M2"]);
    expect(tropPieces.recit.at(-1)?.texte ?? "").toMatch(/plafond/);

    const enveloppe = demarrerNiveau2("2026", "Nora L.");
    enveloppe.enveloppeEur = 14_900;
    enveloppe.preventifChoisi = "brosse-eti-m2";
    const tropEnveloppe = executerPreventifSamedi(enveloppe);
    expect(tropEnveloppe.enveloppeEur).toBe(14_900);
    expect(tropEnveloppe.cumulPiecesEur).toBe(0);
    expect(tropEnveloppe.age["ETI-M2"]).toBe(enveloppe.age["ETI-M2"]);

    const malade = demarrerNiveau2("2026", "Nora L.");
    malade.maladeId = "sofia";
    malade.preventifChoisi = "visite-elec";
    const avant = malade.prochainAge["ETI-M1"];
    const refuse = executerPreventifSamedi(malade);
    expect(refuse.preventifs[0]).toMatchObject({ realise: false, technicienId: null });
    expect(refuse.enveloppeEur).toBe(0);
    expect(refuse.prochainAge["ETI-M1"]).toBe(avant);
    expect(refuse.recit.at(-1)?.texte ?? "").toMatch(/BR/);
  });

  it("ne remet à neuf que l'usure β > 1, et traite visites et rondes sans remplacement", () => {
    expect(remplacementSystematiqueAutorise(modeDe("FAR-M2"))).toBe(true);
    expect(remplacementSystematiqueAutorise(modeDe("ETI-M2"))).toBe(true);
    expect(remplacementSystematiqueAutorise(modeDe("BOU-M1"))).toBe(true);
    expect(remplacementSystematiqueAutorise(modeDe("ETI-M1"))).toBe(false);
    expect(remplacementSystematiqueAutorise(modeDe("BOU-M2"))).toBe(false);
    expect(remplacementSystematiqueAutorise(modeDe("CON-M1"))).toBe(false);
    expect(remplacementSystematiqueAutorise(modeDe("SOU-M1"))).toBe(false);
    expect(ACTIONS_PREVENTIVES.flatMap((action) => [...action.remplacements])).toEqual(["FAR-M2", "ETI-M2"]);

    const graissage = demarrerNiveau2("2026", "Nora L.");
    const ageBou = graissage.age["BOU-M1"] ?? 0;
    graissage.preventifChoisi = "couple-bou-m1";
    const apresGraissage = executerPreventifSamedi(graissage);
    expect(apresGraissage.age["BOU-M1"]).toBeCloseTo(ageBou - 150, 4);
    expect(apresGraissage.age["BOU-M1"]).toBeGreaterThan(0);
    expect(apresGraissage.enveloppeEur).toBe(0);
    expect(apresGraissage.cumulPiecesEur).toBe(0);
    expect(apresGraissage.evenements.at(-1)?.type_maintenance).toBe("preventive_conditionnelle");
    expect(apresGraissage.evenements.at(-1)?.cout_main_oeuvre_eur).toBe(100);

    const ronde = demarrerNiveau2("2026", "Nora L.");
    const ages = {
      "CON-M2": ronde.age["CON-M2"] ?? 0,
      "REM-M3": ronde.age["REM-M3"] ?? 0,
      "SOU-M2": ronde.age["SOU-M2"] ?? 0,
    };
    ronde.preventifChoisi = "ronde-meca";
    const apresRonde = executerPreventifSamedi(ronde);
    expect(apresRonde.age["CON-M2"]).toBeCloseTo(ages["CON-M2"] - 100, 4);
    expect(apresRonde.age["REM-M3"]).toBeCloseTo(ages["REM-M3"] - 100, 4);
    expect(apresRonde.age["SOU-M2"]).toBeCloseTo(ages["SOU-M2"] - 100, 4);
    expect(apresRonde.age["CON-M2"]).not.toBe(0);
    expect(apresRonde.enveloppeEur).toBe(0);

    const imminente = demarrerNiveau2("2026", "Nora L.");
    imminente.age["SOU-M2"] = 350;
    imminente.prochainAge["SOU-M2"] = 360;
    imminente.preventifChoisi = "ronde-meca";
    const apresImminente = executerPreventifSamedi(imminente);
    expect(apresImminente.age["SOU-M2"]).toBeCloseTo(250, 4);
    expect(apresImminente.prochainAge["SOU-M2"]).toBeCloseTo(330, 4);
    expect(apresRonde.evenements.at(-1)?.cout_main_oeuvre_eur).toBe(100);

    const visite = demarrerNiveau2("2026", "Nora L.");
    visite.age["ETI-M1"] = 80;
    visite.age["FAR-M1"] = 40;
    visite.age["SOU-M1"] = 20;
    const prochain = visite.prochainAge["FAR-M1"] ?? 0;
    visite.preventifChoisi = "visite-elec";
    const apresVisite = executerPreventifSamedi(visite);
    expect(apresVisite.age["ETI-M1"]).toBe(80);
    expect(apresVisite.age["FAR-M1"]).toBe(40);
    expect(apresVisite.age["SOU-M1"]).toBe(20);
    expect(apresVisite.prochainAge["FAR-M1"]).toBeCloseTo(prochain + 40, 4);
    expect(apresVisite.detectionAllegée).toEqual(["ETI-M1", "FAR-M1", "SOU-M1"]);
    expect(apresVisite.preventifs[0]?.technicienId).toBe("sofia");
    expect(apresVisite.enveloppeEur).toBe(0);
    expect(apresVisite.evenements.at(-1)?.cout_main_oeuvre_eur).toBe(75);
  });

  it("joue le samedi choisi en semaine 3 dans la simulation, une fois", () => {
    let p = jusquA(3, "planifier");
    p = appliquerNiveau2(p, { type: "arbitrage", choix: "couple-bou-m1" });
    expect(p.preventifChoisi).toBe("couple-bou-m1");
    p = appliquerNiveau2(p, { type: "planning", commandes: [], demandes: [], preventif: "lame-far-m2" });
    expect(p.erreur).toBeNull();
    expect(p.preventifChoisi).toBe("couple-bou-m1");
    let garde = 0;
    while (p.phase !== "bilan" && p.phase !== "termine" && garde < 400) {
      if (p.phase === "intervenir" && p.panne) {
        p = appliquerNiveau2(p, politiqueReferenceN2(p));
      } else if (p.phase === "quete" || p.phase === "evenements" || p.phase === "planifier") {
        p = appliquerNiveau2(p, politiqueReferenceN2(p));
      } else {
        p = appliquerNiveau2(p, politiqueReferenceN2(p));
      }
      if (p.erreur) throw new Error(p.erreur);
      garde += 1;
    }
    const faits = p.preventifs.filter((item) => item.realise && item.actionId === "couple-bou-m1");
    expect(faits).toHaveLength(1);
    expect(faits[0]?.technicienId).toBe("lucas");
    const evenement = p.evenements.find((item) => item.type_maintenance === "preventive_conditionnelle" && item.id_mode_defaillance === "BOU-M1");
    expect(evenement?.cout_main_oeuvre_eur).toBe(100);
    expect(evenement?.cout_pieces_eur).toBe(0);
    expect(evenement?.hors_temps_ouverture).toBe(true);
  });
});

describe("surcharge d'âge mécanique", () => {
  it("laisse usine.json intact et n'ajoute l'âge qu'au niveau 2", () => {
    const brut = readFileSync(new URL("../data/usine.json", import.meta.url), "utf8");
    expect(createHash("sha256").update(brut).digest("hex")).toBe(EMPREINTE_USINE);
    expect(brut).not.toContain("age_initial");
    expect(organesUsureMeca().map((mode) => mode.id_mode)).toEqual(["SOU-M2", "REM-M3", "BOU-M1", "ETI-M2", "FAR-M2", "CON-M2"]);
    expect(estOrganeUsureMeca(modeDe("REM-M1"))).toBe(false);
    expect(modeDe("REM-M1").beta).toBeGreaterThan(1);
    expect(modeDe("BOU-M2").beta).toBe(1);
    expect(modeDe("FAR-M2").gamma_h).toBe(100);

    const niveau1 = jouer("2026", politiqueReference);
    expect(niveau1.rng).toBe(440014105);
    expect(niveau1.evenements.every((ev) => ev.id_equipement === "REM")).toBe(true);
  });

  it("donne 300 à 400 h aux organes d'usure, et 0 aux autres, avec une vie résiduelle devant eux", () => {
    const graines = ["2026", "g45", "0", "usine"];
    for (const graine of graines) {
      const partie = demarrerNiveau2(graine, "Nora L.");
      for (const mode of organesUsureMeca()) {
        const age = partie.age[mode.id_mode] ?? -1;
        expect(age, mode.id_mode).toBeGreaterThanOrEqual(AGE_USURE_MIN_H);
        expect(age, mode.id_mode).toBeLessThanOrEqual(AGE_USURE_MAX_H);
        expect(partie.prochainAge[mode.id_mode] ?? 0, mode.id_mode).toBeGreaterThan(age);
      }
      for (const id of ["REM-M1", "BOU-M2", "SOU-M1", "REM-M2", "ETI-M1", "FAR-M1", "CON-M1"]) {
        expect(partie.age[id], id).toBe(0);
      }
    }
    const state = 2026;
    expect(tirageVieConditionnelle(state, modeDe("BOU-M2"), 0).age).toBeCloseTo(tirageRenouvellement(state, modeDe("BOU-M2")).age, 6);
  });

  it("fait sortir les pannes méca visées et laisse REM-M3 rare", () => {
    const cibles = ["BOU-M1", "SOU-M2", "FAR-M2", "ETI-M2", "REM-M3"] as const;
    const presence: Record<(typeof cibles)[number], number> = { "BOU-M1": 0, "SOU-M2": 0, "FAR-M2": 0, "ETI-M2": 0, "REM-M3": 0 };
    const comptes: Record<(typeof cibles)[number], number> = { "BOU-M1": 0, "SOU-M2": 0, "FAR-M2": 0, "ETI-M2": 0, "REM-M3": 0 };
    const graines = 40;
    for (let i = 0; i < graines; i++) {
      const partie = jouerNiveau2(`age-${i}`, politiqueReferenceN2);
      const vus = new Set<string>();
      for (const ev of partie.evenements) {
        if (!ev.type_maintenance.startsWith("corrective") || ev.hors_temps_ouverture) continue;
        if (!cibles.includes(ev.id_mode_defaillance as (typeof cibles)[number])) continue;
        const id = ev.id_mode_defaillance as (typeof cibles)[number];
        comptes[id] += 1;
        vus.add(id);
      }
      for (const id of vus) presence[id as (typeof cibles)[number]] += 1;
    }
    expect(presence["BOU-M1"]).toBeGreaterThan(presence["REM-M3"]);
    expect(presence["FAR-M2"]).toBeGreaterThan(presence["REM-M3"]);
    expect(presence["SOU-M2"]).toBeGreaterThan(presence["REM-M3"]);
    expect(presence["ETI-M2"]).toBeGreaterThan(presence["REM-M3"]);
    expect(presence["REM-M3"]).toBeLessThan(graines * 0.25);
    expect(comptes["BOU-M1"]).toBeGreaterThan(comptes["REM-M3"]);
    expect(comptes["FAR-M2"]).toBeGreaterThan(comptes["REM-M3"]);
  });

  it("garde un coût de référence cohérent sur la graine 2026, et le barème 18/5/2", () => {
    const partie = jouerNiveau2("2026", politiqueReferenceN2);
    const evaluation = evaluerNiveau2(partie);
    expect(evaluation.coutReference).toBeCloseTo(evaluation.coutGlobal, 6);
    expect(evaluation.coutReference).toBeCloseTo(coutGlobalNote(partie), 6);
    expect(evaluation.coutReference).toBeGreaterThan(0);
    const plein = calculerScoreNiveau2({
      aoGoulotPct: 100,
      trsPct: 80,
      coutGlobal: 100,
      coutReference: 100,
      calculs: [{ credit: 1 }],
      bons: [{ credit: 1 }],
      depassements: [{ credit: 1 }],
      goulotPremierCoup: true,
    });
    expect(plein.pointsCalculs).toBe(18);
    expect(plein.pointsBon).toBe(5);
    expect(plein.pointsDepassement).toBe(2);
    expect(NIVEAU_2.budgetGlobalEur).toBe(15_000);
    expect(NIVEAU_2.plafondPiecesEur).toBe(7_000);
  });
});

describe("sauvegarde", () => {
  it("reprend les arbitrages et le préventif, et repart de zéro sur une nouvelle partie", () => {
    let p = jusquA(3, "planifier");
    p = appliquerNiveau2(p, { type: "arbitrage", choix: "lame-far-m2" });
    p = appliquerNiveau2(p, { type: "planning", commandes: [], demandes: [] });
    const relu = restaurerPartieN2(JSON.parse(JSON.stringify(p)) as PartieN2);
    expect(relu.arbitrages).toEqual(p.arbitrages);
    expect(relu.preventifChoisi).toBe("lame-far-m2");
    const rejouee = rejouerNiveau2(p.seedLabel, p.pseudo, p.journal);
    expect(rejouee.arbitrages).toEqual(p.arbitrages);
    expect(rejouee.preventifChoisi).toBe(p.preventifChoisi);
    const neuve = demarrerNiveau2(p.seedLabel, p.pseudo);
    expect(neuve.arbitrages).toEqual([]);
    expect(neuve.preventifs).toEqual([]);
    expect(neuve.preventifChoisi).toBeNull();

    const ancienne = demarrerNiveau2("ancienne", "Nora L.");
    const brut = JSON.parse(JSON.stringify(ancienne)) as Partial<PartieN2>;
    delete brut.arbitrages;
    delete brut.preventifs;
    delete brut.preventifChoisi;
    delete brut.detectionAllegée;
    const chargee = restaurerPartieN2(brut as PartieN2);
    expect(chargee.arbitrages).toEqual([]);
    expect(chargee.preventifs).toEqual([]);
    expect(chargee.preventifChoisi).toBeNull();
    expect(chargee.detectionAllegée).toEqual([]);
  });
});
