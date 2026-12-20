import { describe, expect, it } from "vitest";
import { jouer, politiqueReference } from "../src/sim/partie";
import { jouerNiveau2, politiqueReferenceN2 } from "../src/sim/partie-niveau2";
import {
  appliquerNiveau3,
  coutGlobalPartieN3,
  demarrerNiveau3,
  evaluerNiveau3,
  jouerNiveau3,
  politiqueReferenceN3,
} from "../src/sim/partie-niveau3";
import { tacheN3DuTour } from "../src/sim/variete-n3";
import { pieceParRef, usine } from "../src/sim/usine";
import { ORDRE_ETAPES } from "../src/sim/consignation-n3";

describe("niveau 3, partie complète", () => {
  it("enchaîne les 8 semaines, O-VIB, ronde, PC et barème sans rupture de référence", () => {
    const partie = jouerNiveau3("2026", politiqueReferenceN3);
    expect(partie.phase).toBe("termine");
    expect(partie.tour).toBe(8);
    expect(partie.budget.oVibAchete).toBe(true);
    expect(partie.surveillanceOVib).toBe(true);
    expect(partie.vibratoire.courbe.filter((p) => !p.oubliee)).toHaveLength(8);
    expect(partie.pcParRef["P-REM-01"]).toBe(2);
    expect(partie.ruptureNonExcusee).toBe(false);
    expect(partie.consignation.malusCumule).toBe(0);
    expect(partie.bilansClos).toHaveLength(8);
    const evaluation = evaluerNiveau3(partie);
    expect(evaluation.score.passage).toBe(true);
    expect(evaluation.coutGlobal).toBe(coutGlobalPartieN3(partie));
    expect(evaluation.photo.tr).toBe(640);
    expect(partie.badgePilote).toBe(true);
  });

  it("bloque l'intervention sans consignation et journalise le malus", () => {
    let p = demarrerNiveau3("consigne", "test");
    p = appliquerNiveau3(p, { type: "goulot", equipement: "REM" });
    p = appliquerNiveau3(p, politiqueReferenceN3(p));
    while (p.phase === "evenements" || p.phase === "consignation" || p.phase === "intervenir") {
      if (p.phase === "evenements") {
        p = appliquerNiveau3(p, { type: "lire" });
        continue;
      }
      if (p.phase === "consignation" && p.panne) {
        const avant = p.consignation.malusCumule;
        p = appliquerNiveau3(p, {
          type: "intervention",
          choix: {
            nature: "curatif",
            intervenant: "interne",
            approvisionnement: "stock",
            techniciens: ["lucas"],
            epi: [],
            demandes: [],
          },
        });
        expect(p.phase).toBe("consignation");
        expect(p.consignation.malusCumule).toBe(avant + 5);
        expect(p.erreur).toMatch(/bloquée/);
        p = { ...p, erreur: null };
        const modeType = p.consignation.session?.typeRequis ?? "les_deux";
        p = appliquerNiveau3(p, { type: "consignation-type", consignation: modeType });
        for (const etape of ORDRE_ETAPES) p = appliquerNiveau3(p, { type: "consignation-etape", etape });
        expect(p.phase).toBe("intervenir");
        break;
      }
      if (p.phase === "intervenir") break;
      break;
    }
  });

  it("décrit la variété S1–S8 et n'active que les événements N3", () => {
    expect(tacheN3DuTour(1)?.id).toBe("briefing");
    expect(tacheN3DuTour(2)?.id).toBe("pc");
    expect(tacheN3DuTour(3)?.id).toBe("vibratoire");
    expect(tacheN3DuTour(4)?.id).toBe("consignation");
    expect(tacheN3DuTour(5)?.id).toBe("fournisseur");
    expect(tacheN3DuTour(6)?.id).toBe("possession");
    expect(tacheN3DuTour(7)?.id).toBe("conditionnel");
    expect(tacheN3DuTour(8)?.id).toBe("bilan");
    const partie = jouerNiveau3("e08", politiqueReferenceN3);
    expect(partie.e08Fait).toBe(true);
    expect(partie.recit.some((l) => l.texte.includes("directrice"))).toBe(true);
  });

  it("programme REM-M3 le samedi quand P-REM-04 est là, sans régresser N1 ni N2", () => {
    const partie = jouerNiveau3("2026", politiqueReferenceN3);
    expect(partie.vibratoire.interventionFaite).toBe(true);
    const samedi = partie.evenements.find((ev) => ev.id_mode_defaillance === "REM-M3" && ev.hors_temps_ouverture);
    expect(samedi?.duree_arret_totale_h).toBe(0);
    expect(samedi?.cout_main_oeuvre_eur).toBeGreaterThanOrEqual(1_100);
    expect(usine.meta.version).toBe("1.0");
    expect(pieceParRef("P-REM-04").stock_initial).toBe(0);
    const n1 = jouer("2026", politiqueReference);
    expect(n1.evenements.every((item) => item.id_equipement === "REM")).toBe(true);
    const n2 = jouerNiveau2("2026", politiqueReferenceN2);
    expect(n2.phase).toBe("termine");
  });
});
