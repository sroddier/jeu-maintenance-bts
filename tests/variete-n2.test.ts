import { describe, expect, it } from "vitest";
import { ageInitialNiveau2, ACTIONS_PREVENTIF, TAUX_MO_SAMEDI, mainOeuvreSamedi, tacheSemaine } from "../src/sim/variete-n2";
import {
  appliquerNiveau2,
  demarrerNiveau2,
  jouerNiveau2,
  politiqueReferenceN2,
  restaurerPartieN2,
  rejouerNiveau2,
  type PartieN2,
} from "../src/sim/partie-niveau2";
import { jouer, politiqueReference } from "../src/sim/partie";
import { usine } from "../src/sim/usine";

function mode(id: string) {
  const trouve = usine.equipements.flatMap((eq) => eq.modes).find((item) => item.id_mode === id);
  if (!trouve) throw new Error(id);
  return trouve;
}

function jusquAuPlanning(tour: number): PartieN2 {
  let p = demarrerNiveau2("2026", "Nora L.");
  let garde = 0;
  while (!(p.phase === "planifier" && p.tour === tour) && p.phase !== "termine" && garde < 800) {
    p = appliquerNiveau2(p, politiqueReferenceN2(p));
    if (p.erreur) throw new Error(p.erreur);
    garde += 1;
  }
  return p;
}

describe("âge initial d'usure, niveau 2 seulement", () => {
  it("met 300 à 400 h sur le mécanique β > 1, et 0 sinon, sans écrire usine.json", () => {
    for (const item of usine.equipements.flatMap((eq) => eq.modes)) {
      const age = ageInitialNiveau2(item);
      if (item.specialite === "mecanique" && item.beta > 1) {
        expect(age).toBeGreaterThanOrEqual(300);
        expect(age).toBeLessThanOrEqual(400);
      } else {
        expect(age).toBe(0);
      }
      expect(item).not.toHaveProperty("age_initial_h");
    }
    const partie = demarrerNiveau2("2026", "Nora L.");
    expect(partie.age["BOU-M1"]).toBe(ageInitialNiveau2(mode("BOU-M1")));
    expect(partie.age["SOU-M1"]).toBe(0);
    expect(partie.age["BOU-M2"]).toBe(0);
    expect(partie.prochainAge["FAR-M2"]).toBeGreaterThan(partie.age["FAR-M2"]);
  });

  it("fait sortir plus souvent BOU-M1, SOU-M2, FAR-M2 et ETI-M2 que REM-M3", () => {
    const cibles = ["BOU-M1", "SOU-M2", "FAR-M2", "ETI-M2"];
    let usure = 0;
    let rem3 = 0;
    const graines = 24;
    for (let i = 0; i < graines; i++) {
      const partie = jouerNiveau2(`age-${i}`, politiqueReferenceN2);
      for (const ev of partie.evenements) {
        if (!ev.type_maintenance.startsWith("corrective")) continue;
        if (cibles.includes(ev.id_mode_defaillance)) usure += 1;
        if (ev.id_mode_defaillance === "REM-M3") rem3 += 1;
      }
    }
    expect(usure / graines).toBeGreaterThan(rem3 / graines);
    expect(rem3 / graines).toBeLessThan(1.5);
    expect(usure / graines).toBeGreaterThan(1);
  }, 60_000);
});

describe("préventif samedi", () => {
  it("facture la main-d'œuvre à 50 €/h hors enveloppe, et les pièces dans les deux plafonds", () => {
    for (const action of ACTIONS_PREVENTIF) {
      expect(mainOeuvreSamedi(action)).toBeCloseTo(action.heures * TAUX_MO_SAMEDI, 6);
      if (action.remplacement) {
        for (const id of action.modes) expect(mode(id).beta).toBeGreaterThan(1);
        expect(action.piece).not.toBeNull();
      }
    }
    expect(ACTIONS_PREVENTIF.find((action) => action.id === "lame-far-m2")?.piece?.prix).toBe(150);
    expect(ACTIONS_PREVENTIF.find((action) => action.id === "brosse-eti-m2")?.piece?.prix).toBe(120);
    expect(ACTIONS_PREVENTIF.find((action) => action.id === "visite-elec")?.habilitation).toBe("BR");

    let sans = demarrerNiveau2("visite", "Nora L.");
    sans = appliquerNiveau2(sans, { type: "goulot", equipement: "REM" });
    sans = appliquerNiveau2(sans, { type: "planning", commandes: [], demandes: [], preventif: null });
    let avec = demarrerNiveau2("visite", "Nora L.");
    avec = appliquerNiveau2(avec, { type: "goulot", equipement: "REM" });
    avec = appliquerNiveau2(avec, { type: "planning", commandes: [], demandes: [], preventif: "couple-bou-m1" });
    expect(avec.erreur).toBeNull();
    const avancer = (depart: PartieN2) => {
      let courant = depart;
      let garde = 0;
      while (courant.tour === 1 && courant.phase !== "termine" && garde < 300) {
        courant = appliquerNiveau2(courant, politiqueReferenceN2(courant));
        if (courant.erreur) throw new Error(courant.erreur);
        garde += 1;
      }
      return courant;
    };
    sans = avancer(sans);
    avec = avancer(avec);
    expect(avec.variete.moSamediEur).toBe(100);
    expect(avec.age["BOU-M1"]).toBeCloseTo(Math.max(0, sans.age["BOU-M1"] - 80), 4);
    expect(avec.enveloppeEur).toBeCloseTo(sans.enveloppeEur, 4);
    const visite = avec.evenements.find((ev) => ev.type_maintenance === "preventive_visite");
    expect(visite?.cout_total_eur).toBe(0);
    expect(visite?.cout_main_oeuvre_eur).toBe(100);
    expect(visite?.hors_temps_ouverture).toBe(true);
  });

  it("refuse Sofia malade sur la visite BR, une pièce absente, et un plafond pièces dépassé", () => {
    let p = demarrerNiveau2("refus", "Nora L.");
    p = appliquerNiveau2(p, { type: "goulot", equipement: "REM" });
    p.maladeId = "sofia";
    const malade = appliquerNiveau2(p, { type: "planning", commandes: [], demandes: [], preventif: "visite-elec" });
    expect(malade.erreur).toMatch(/Sofia/);
    expect(malade.phase).toBe("planifier");

    const vide = structuredClone(p);
    vide.maladeId = null;
    for (const lot of vide.stock) if (lot.ref === "P-FAR-02") lot.qte = 0;
    const manque = appliquerNiveau2(vide, { type: "planning", commandes: [], demandes: [], preventif: "lame-far-m2" });
    expect(manque.erreur).toMatch(/P-FAR-02/);
    expect(manque.phase).toBe("planifier");

    const plein = structuredClone(p);
    plein.maladeId = null;
    plein.cumulPiecesEur = 6900;
    const plafond = appliquerNiveau2(plein, { type: "planning", commandes: [], demandes: [], preventif: "lame-far-m2" });
    expect(plafond.erreur).toMatch(/plafond/);
    expect(plafond.enveloppeEur).toBe(p.enveloppeEur);
  });

  it("remet l'âge à zéro pour un remplacement β > 1, pièces seules dans l'enveloppe", () => {
    let p = demarrerNiveau2("lame", "Nora L.");
    expect(p.age["FAR-M2"]).toBeGreaterThanOrEqual(300);
    p = appliquerNiveau2(p, { type: "goulot", equipement: "REM" });
    p = appliquerNiveau2(p, { type: "planning", commandes: [], demandes: [], preventif: "lame-far-m2" });
    expect(p.erreur).toBeNull();
    let garde = 0;
    while (p.tour === 1 && p.phase !== "termine" && garde < 300) {
      p = appliquerNiveau2(p, politiqueReferenceN2(p));
      if (p.erreur) throw new Error(p.erreur);
      garde += 1;
    }
    const fait = p.evenements.find((ev) => ev.description.includes("lame FAR-M2"));
    if (fait) {
      expect(p.age["FAR-M2"]).toBe(0);
      expect(fait.cout_total_eur).toBe(150);
      expect(fait.cout_main_oeuvre_eur).toBe(50);
      expect(p.variete.moSamediEur).toBe(50);
    } else {
      expect(p.recit.some((ligne) => ligne.texte.includes("P-FAR-02"))).toBe(true);
    }
  });
});

describe("arbitrages S2 à S8", () => {
  it("propose la tâche de chaque semaine et l'enregistre sans point de barème", () => {
    expect(tacheSemaine(1)).toBeNull();
    expect(tacheSemaine(2)?.choix.map((choix) => choix.id)).toEqual(["production", "maintenance"]);
    expect(tacheSemaine(3)?.titre).toMatch(/Préventif/);
    expect(tacheSemaine(4)?.titre).toMatch(/Diagnostic sur symptômes/);
    expect(tacheSemaine(4)?.choix).toEqual([]);
    expect(tacheSemaine(5)?.choix.map((choix) => choix.id)).toEqual(["reaffecter", "sous-traiter", "depanner"]);
    expect(tacheSemaine(6)?.choix.map((choix) => choix.id)).toEqual(["standard", "express", "attendre"]);
    expect(tacheSemaine(7)?.choix.map((choix) => choix.id)).toEqual(["lecture", "multimetre", "reset"]);
    expect(tacheSemaine(8)?.choix.map((choix) => choix.id)).toEqual(["fiabilite", "cout", "trs"]);

    const p2 = jusquAuPlanning(2);
    const notes = p2.notesBon.length;
    const prod = appliquerNiveau2(p2, {
      type: "planning",
      commandes: [],
      demandes: [],
      arbitrage: "production",
      preventif: "couple-bou-m1",
    });
    expect(prod.erreur).toBeNull();
    expect(prod.variete.arbitrages).toEqual([{ tour: 2, choix: "production" }]);
    expect(prod.variete.preventifs.at(-1)?.action).toBeNull();
    expect(prod.notesBon.length).toBeGreaterThanOrEqual(notes);

    const p5 = jusquAuPlanning(5);
    const tactique = appliquerNiveau2(p5, { type: "planning", commandes: [], demandes: [], arbitrage: "sous-traiter" });
    expect(tactique.variete.arbitrages.some((ligne) => ligne.tour === 5 && ligne.choix === "sous-traiter")).toBe(true);

    const p7 = jusquAuPlanning(7);
    const elec = p7.competences.diagnosticsElec;
    const lecture = appliquerNiveau2(p7, { type: "planning", commandes: [], demandes: [], arbitrage: "lecture" });
    expect(lecture.competences.diagnosticsElec).toBe(elec + 1);
    const rate = appliquerNiveau2(p7, { type: "planning", commandes: [], demandes: [], arbitrage: "reset" });
    expect(rate.competences.diagnosticsElec).toBe(elec);
  });

  it("retrouve les choix après rechargement et les remet à zéro pour une nouvelle partie", () => {
    let p = jusquAuPlanning(6);
    p = appliquerNiveau2(p, { type: "planning", commandes: [], demandes: [], arbitrage: "attendre", preventif: null });
    const relu = restaurerPartieN2(JSON.parse(JSON.stringify(p)) as PartieN2);
    expect(relu.variete.arbitrages.some((ligne) => ligne.tour === 6 && ligne.choix === "attendre")).toBe(true);
    const rejouee = rejouerNiveau2(p.seedLabel, p.pseudo, p.journal);
    expect(rejouee.variete.arbitrages.some((ligne) => ligne.tour === 6 && ligne.choix === "attendre")).toBe(true);
    const neuve = demarrerNiveau2(p.seedLabel, p.pseudo);
    expect(neuve.variete.arbitrages).toEqual([]);
    expect(neuve.variete.preventifs).toEqual([]);
    expect(neuve.variete.moSamediEur).toBe(0);
  });
});

describe("niveau 1", () => {
  it("reste figé", () => {
    const niveau1 = jouer("2026", politiqueReference);
    expect(niveau1.rng).toBe(440014105);
    expect(niveau1.evenements.every((ev) => ev.id_equipement === "REM")).toBe(true);
  });
});
