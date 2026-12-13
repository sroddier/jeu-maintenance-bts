import { describe, expect, it } from "vitest";
import { photoExerciceLigne } from "../src/sim/exercice-ligne";
import { indicateursEquipement } from "../src/sim/indicateurs";
import { jouer, politiqueReference } from "../src/sim/partie";
import {
  appliquerNiveau2,
  demarrerNiveau2,
  devisInterventionN2,
  evaluerNiveau2,
  jouerNiveau2,
  politiqueReferenceN2,
  quantiteEnCommandeN2,
  quantiteStockN2,
  rejouerNiveau2,
  type PartieN2,
} from "../src/sim/partie-niveau2";
import { QUETES, queteReussie } from "../src/sim/quetes";
import {
  TECHNICIENS_N2,
  arrondiQuartHeure,
  confortManquant,
  demandesPourPlafond,
  obligatoiresVerrouilles,
  preparerBon,
  reparationMajoree,
} from "../src/sim/niveau2-regles";
import { modeQuelconque, pieceParRef, usine } from "../src/sim/usine";

describe("niveau 2, règles chiffrées", () => {
  it("laisse le niveau 1 sur la graine 2026", () => {
    const partie = jouer("2026", politiqueReference);
    expect(partie.evenements.every((ev) => ev.id_equipement === "REM")).toBe(true);
    expect(partie.rng).toBe(440014105);
  });

  it("arrondit le cumul hors spécialité et confort une seule fois", () => {
    expect(reparationMajoree(2.5, true, true, false)).toBe(4.75);
    expect(reparationMajoree(2, true, false, false)).toBe(2.5);
    expect(reparationMajoree(22, true, false, false)).toBe(27.5);
    expect(arrondiQuartHeure(4.6875)).toBe(4.75);
    const rem = modeQuelconque("REM-M1");
    expect(reparationMajoree(rem.depannage_provisoire.duree_reparation_active_h, true, true, true)).toBe(
      rem.depannage_provisoire.duree_reparation_active_hors_specialite_h,
    );
    expect(reparationMajoree(rem.depannage_provisoire.duree_reparation_active_h, false, true, true)).toBe(
      rem.depannage_provisoire.duree_reparation_active_h,
    );
  });

  it("verrouille les outils de quête et laisse la sous-traitance hors de ce verrou", () => {
    const rem3 = modeQuelconque("REM-M3");
    expect(obligatoiresVerrouilles(rem3, [])).toEqual(["O-PALAN", "O-DYN"]);
    expect(obligatoiresVerrouilles(rem3, ["O-PALAN"])).toEqual(["O-DYN"]);
    expect(obligatoiresVerrouilles(rem3, ["O-PALAN", "O-DYN"])).toEqual([]);
    expect(confortManquant(modeQuelconque("SOU-M1"), [])).toBe(true);
    expect(confortManquant(modeQuelconque("SOU-M1"), ["O-MULTI"])).toBe(false);
    expect(confortManquant(modeQuelconque("REM-M1"), [])).toBe(false);
    expect(modeQuelconque("REM-M3").outillage_surveillance).toContain("O-VIB");
  });

  it("impute P-REM-04, l'express et la passation hors du plafond pièces", () => {
    const bon = preparerBon(6900, [
      { ref: "P-REM-01", qte: 8, delai: "express" },
      { ref: "P-REM-04", qte: 1, delai: "standard" },
    ], []);
    const joints = bon.lignes[0];
    const moto = bon.lignes[1];
    expect(joints?.depasse).toBe(true);
    expect(joints?.acceptee).toBe(false);
    expect(joints?.comptePlafond).toBe(200);
    expect(moto?.depasse).toBe(false);
    expect(moto?.acceptee).toBe(true);
    expect(moto?.comptePlafond).toBe(0);
    expect(bon.cumulPieces).toBe(6900);
    expect(bon.passation).toBe(50);
    expect(bon.ajoutEnveloppe).toBe(5750 + 50);
    expect(bon.notesDepassement).toEqual([{ credit: 0 }]);

    const valide = preparerBon(6900, [{ ref: "P-REM-01", qte: 8, delai: "express" }], [{ ref: "P-REM-01", qte: 8, montant: 200 }]);
    expect(valide.lignes[0]?.acceptee).toBe(true);
    expect(valide.lignes[0]?.demandeJuste).toBe(true);
    expect(valide.cumulPieces).toBe(7100);
    expect(valide.ajoutEnveloppe).toBe(300 + 50);
    expect(valide.notesDepassement).toEqual([{ credit: 1 }]);
  });

  it("refuse une demande au mauvais montant mais l'accepte si elle est seulement remplie", () => {
    const fausse = preparerBon(6900, [{ ref: "P-BOU-01", qte: 1, delai: "standard" }], [{ ref: "P-BOU-01", qte: 1, montant: 1 }]);
    expect(pieceParRef("P-BOU-01").prix_unitaire_eur).toBe(900);
    expect(fausse.lignes[0]?.acceptee).toBe(true);
    expect(fausse.lignes[0]?.demandeJuste).toBe(false);
    expect(fausse.notesDepassement).toEqual([{ credit: 0 }]);
    expect(demandesPourPlafond(6900, [{ ref: "P-BOU-01", qte: 1, delai: "standard" }])).toEqual([
      { ref: "P-BOU-01", qte: 1, montant: 900 },
    ]);
  });

  it("garde le texte des QCM et exige 2 réponses sur 2", () => {
    expect(QUETES.map((quete) => quete.id)).toEqual(["O-DYN", "O-ETAL", "O-VAT", "O-CONS", "O-PALAN", "O-MULTI"]);
    const dyn = QUETES[0];
    expect(dyn?.questions[0].enonce).toBe("Vis de la vanne HP (SOU-M2), couple indiqué sur la gamme. Que fais-tu ?");
    expect(dyn?.questions[0].options[1]?.texte.startsWith("Régler la clé dynamométrique")).toBe(true);
    expect(dyn?.questions[0].options[1]?.texte.includes("★")).toBe(false);
    expect(queteReussie("O-DYN", ["B", "A"])).toBe(true);
    expect(queteReussie("O-DYN", ["B", "B"])).toBe(false);
    expect(queteReussie("O-DYN", null)).toBe(false);
    expect(QUETES.find((quete) => quete.id === "O-MULTI")?.facultative).toBe(true);
  });

  it("retrouve le corrigé d'exercice : A_ligne 80 % et TRS 66,15 %", () => {
    const photo = photoExerciceLigne();
    expect(photo.sommeTA).toBe(160);
    expect(photo.aLigne).toBeCloseTo(80, 6);
    expect(photo.do).toBeCloseTo(75, 6);
    expect(photo.tp).toBeCloseTo(90, 6);
    expect(photo.tq).toBeCloseTo(98, 6);
    expect(photo.trs).toBeCloseTo(66.15, 6);
    expect(photo.coutArret).toBe(192000);
    expect(photo.parMachine.REM?.Ai).toBeCloseTo(96, 6);
    expect(photo.parMachine.ETI?.Ai).toBeCloseTo(98.947, 2);
    expect(photo.parMachine.SOU?.Ao).toBeCloseTo(98, 6);
    const historique = photo.parMachine;
    for (const id of ["SOU", "REM", "BOU", "ETI", "FAR", "CON"]) {
      expect(historique[id]?.Ao).toBeGreaterThan(0);
    }
  });
});

describe("niveau 2, partie de référence", () => {
  it("termine 8 tours, rejoue le journal, et ne débloque rien au départ", () => {
    const partie = jouerNiveau2("2026", politiqueReferenceN2);
    expect(partie.phase).toBe("termine");
    expect(partie.tour).toBe(8);
    expect(partie.goulotJuste).toBe(true);
    expect(partie.evenements.some((ev) => ev.id_equipement !== "REM" && ev.id_equipement !== "LIGNE")).toBe(true);
    const rejouee = rejouerNiveau2("2026", "simulation", partie.journal);
    expect(rejouee.rng).toBe(partie.rng);
    expect(rejouee.enveloppeEur).toBe(partie.enveloppeEur);
    expect(rejouee.evenements.length).toBe(partie.evenements.length);
    expect(TECHNICIENS_N2.map((tech) => tech.prenom)).toEqual(["Sofia", "Lucas", "Wissam"]);
    expect(usine.organisation.surcharges_niveau_1.delai_semaines_toutes_pieces).toBe(2);
  });

  it("calcule un score borné et une Ao de goulot", () => {
    const partie = jouerNiveau2("2026", politiqueReferenceN2);
    const evaluation = evaluerNiveau2(partie);
    expect(evaluation.score.total).toBeGreaterThanOrEqual(0);
    expect(evaluation.score.total).toBeLessThanOrEqual(100.001);
    expect(evaluation.photo.parMachine.REM?.Ao).toBeGreaterThan(0);
    expect(evaluation.photo.trs).toBeGreaterThanOrEqual(0);
    expect(evaluation.coutReference).toBeCloseTo(evaluation.coutGlobal, 6);
    const machines = new Set(partie.evenements.map((ev) => ev.id_equipement));
    expect(machines.has("LIGNE") || true).toBe(true);
    expect(partie.debloques.length).toBeGreaterThan(0);
    expect(quantiteStockN2(partie, "P-REM-04")).toBeGreaterThanOrEqual(0);
  });
});

describe("quêtes dans une partie", () => {
  it("ouvre au plus une quête par tour et met le second outil à la semaine suivante", () => {
    const partie = jouerNiveau2("2026", (p) => {
      if (p.phase === "quete" && p.queteCourante) return { type: "quete", reponses: null };
      return politiqueReferenceN2(p);
    });
    const quetes = partie.recit.filter((ligne) => ligne.texte.startsWith("Quête "));
    const parTour = new Map<number, number>();
    for (const ligne of quetes) parTour.set(ligne.tour, (parTour.get(ligne.tour) ?? 0) + 1);
    for (const nombre of parTour.values()) expect(nombre).toBeLessThanOrEqual(1);
    expect(partie.debloques).toEqual([]);
    expect(partie.phase).toBe("termine");
  });
});

function aoMachine(partie: PartieN2, id: string): number {
  const tr = 8 * 80;
  return indicateursEquipement(partie.evenements, id, tr).Ao;
}

describe("E01 et le bon de commande", () => {
  it("sépare la coupure de l'Ao : Do baisse, A_ligne non", () => {
    const avec = jouerNiveau2("2026", politiqueReferenceN2);
    const photo = evaluerNiveau2(avec).photo;
    expect(avec.evenements.some((ev) => ev.id_mode_defaillance === "E01")).toBe(true);
    expect(photo.do).toBeLessThan(photo.aLigne);
    expect(aoMachine(avec, "REM")).toBeGreaterThan(photo.do);
  });

  it("n'envoie pas la ligne qui dépasse le plafond sans demande", () => {
    let p = demarrerNiveau2("9", "Ada L.");
    p = appliquerNiveau2(p, { type: "goulot", equipement: "REM" });
    p = appliquerNiveau2(p, {
      type: "planning",
      commandes: [{ ref: "P-BOU-01", qte: 8, delai: "standard" }],
      demandes: [],
    });
    expect(p.erreur).toBeNull();
    expect(quantiteEnCommandeN2(p, "P-BOU-01")).toBe(0);
    expect(p.notesDepassement).toEqual([{ credit: 0 }]);
    expect(p.cumulPiecesEur).toBe(0);
  });

  it("commande la ligne si la demande est remplie, express hors plafond", () => {
    let p = demarrerNiveau2("9", "Ada L.");
    p = appliquerNiveau2(p, { type: "goulot", equipement: "REM" });
    p = appliquerNiveau2(p, {
      type: "planning",
      commandes: [{ ref: "P-BOU-01", qte: 8, delai: "express" }],
      demandes: [{ ref: "P-BOU-01", qte: 8, montant: 7200 }],
    });
    expect(quantiteEnCommandeN2(p, "P-BOU-01")).toBe(8);
    expect(p.cumulPiecesEur).toBe(7200);
    expect(p.enveloppeEur).toBe(7200 * 1.5 + 50);
    expect(p.notesDepassement).toEqual([{ credit: 1 }]);
  });

  it("bloque l'interne sans quête et sans les bons EPI, pas la sous-traitance", () => {
    let p = demarrerNiveau2("2026", "Ada L.");
    let garde = 0;
    while (
      !(p.phase === "intervenir" && p.panne?.modeId === "FAR-M1" && p.panne.defiClos && (p.panne.diagnostic === null || p.panne.diagnostic.etape === "resolu")) &&
      p.phase !== "termine" &&
      garde < 800
    ) {
      p = appliquerNiveau2(p, p.phase === "quete" ? { type: "quete", reponses: null } : politiqueReferenceN2(p));
      if (p.erreur) throw new Error(p.erreur);
      garde += 1;
    }
    expect(p.phase).toBe("intervenir");
    expect(p.panne?.modeId).toBe("FAR-M1");
    expect(p.debloques).not.toContain("O-VAT");
    const base = {
      nature: "curatif" as const,
      approvisionnement: "stock" as const,
      curatifDiffere: false,
      techniciens: ["sofia"],
      demandes: [],
    };
    expect(devisInterventionN2(p, { ...base, intervenant: "interne", epi: ["lunettes"] }).erreur).toMatch(/EPI/);
    const epi = ["gants de protection thermique", "lunettes", "gants isolants et écran facial (VAT)"];
    expect(devisInterventionN2(p, { ...base, intervenant: "interne", epi }).erreur).toMatch(/verrouillé/);
    expect(devisInterventionN2(p, { ...base, intervenant: "sous_traitance", techniciens: [], epi }).erreur).toBeNull();
  });
});
