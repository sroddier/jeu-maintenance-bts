import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { htmlCarte } from "../src/ui/carte-joueur";
import {
  FICHES_TECHNICIENS,
  MINI_DEFIS,
  competencesInitiales,
  defiParId,
  defiPropose,
  plafondJauge,
  pointsJauge,
  texteAffectation,
} from "../src/sim/competences-n2";
import { ficheDiagnostic } from "../src/sim/diagnostic-n2";
import { etatFormationsInitial } from "../src/sim/formations-n2";
import { horsSpecialite } from "../src/sim/niveau2-regles";
import {
  appliquerNiveau2,
  demarrerNiveau2,
  politiqueReferenceN2,
  restaurerPartieN2,
  rejouerNiveau2,
  type PartieN2,
} from "../src/sim/partie-niveau2";
import { jouer, politiqueReference } from "../src/sim/partie";
import { QUETES, queteReussie } from "../src/sim/quetes";
import { usine } from "../src/sim/usine";

const EMPREINTE_QUETES = "e3dd7f7d7338f1b8499c947c1b66dda183a8b48c6b18144d04833ba3d8de68db";

function jusquA(predicat: (p: PartieN2) => boolean): PartieN2 {
  let p = demarrerNiveau2("2026", "Nora L.");
  let garde = 0;
  while (!predicat(p) && p.phase !== "termine" && garde < 500) {
    p = appliquerNiveau2(p, politiqueReferenceN2(p));
    if (p.erreur) throw new Error(p.erreur);
    garde += 1;
  }
  return p;
}

describe("jauges et fiches", () => {
  it("affiche Mécanique et Électricité, et fait monter la jauge sans note", () => {
    const vide = competencesInitiales();
    expect(pointsJauge("mecanique", vide, [])).toBe(0);
    expect(pointsJauge("electrique", vide, ["O-VAT", "O-DYN"])).toBe(1);
    expect(pointsJauge("mecanique", vide, ["O-VAT", "O-DYN"])).toBe(1);
    const avec = { diagnosticsMeca: 1, diagnosticsElec: 2, defis: ["palan", "vat"] };
    expect(pointsJauge("mecanique", avec, [])).toBe(2);
    expect(pointsJauge("electrique", avec, [])).toBe(3);
    expect(plafondJauge("electrique")).toBeGreaterThan(pointsJauge("electrique", avec, []));

    const html = htmlCarte("Nora L.", etatFormationsInitial(), avec, ["O-VAT"]);
    expect(html).toContain("Mécanique");
    expect(html).toContain("Électricité");
    expect(html).toContain("ne changent ni l'enveloppe");
    expect(html).toContain("O-VAT maîtrisé");
  });

  it("décrit Sofia, Lucas et Wissam à partir des spécialités déjà jouées", () => {
    expect(FICHES_TECHNICIENS.map((fiche) => fiche.prenom)).toEqual(["Sofia", "Lucas", "Wissam"]);
    const sofia = FICHES_TECHNICIENS[0];
    const lucas = FICHES_TECHNICIENS[1];
    const wissam = FICHES_TECHNICIENS[2];
    expect(sofia?.specialite).toBe("electrique");
    expect(sofia?.habilitation).toBe("BR");
    expect(sofia?.niveauElec).toBe(3);
    expect(lucas?.specialite).toBe("mecanique");
    expect(lucas?.nom).toBe("Garnier");
    expect(wissam?.nom).toBeNull();
    expect(wissam?.specialite).toBe("mecanique");
    expect(wissam?.pointsForts).toMatch(/palan/i);
    const html = htmlCarte("Nora", etatFormationsInitial());
    expect(html).toContain("Sofia Martins");
    expect(html).toContain("Lucas Garnier");
    expect(html).toContain(">Wissam<");
  });

  it("affiche spécialiste ou hors spécialité +25 % comme la règle de temps déjà en place", () => {
    const elec = usine.equipements.flatMap((eq) => eq.modes).find((mode) => mode.id_mode === "SOU-M1");
    const meca = usine.equipements.flatMap((eq) => eq.modes).find((mode) => mode.id_mode === "SOU-M2");
    if (!elec || !meca) throw new Error("modes");
    expect(texteAffectation("electrique", [])).toBeNull();
    expect(texteAffectation("electrique", ["sofia"])).toBe("spécialiste");
    expect(horsSpecialite(elec, ["sofia"])).toBe(false);
    expect(texteAffectation("electrique", ["lucas"])).toBe("hors spécialité +25 %");
    expect(horsSpecialite(elec, ["lucas"])).toBe(true);
    expect(texteAffectation("electrique", ["lucas", "sofia"])).toBe("spécialiste");
    expect(horsSpecialite(elec, ["lucas", "sofia"])).toBe(false);
    expect(texteAffectation("mecanique", ["wissam"])).toBe("spécialiste");
    expect(horsSpecialite(meca, ["wissam"])).toBe(false);
    expect(texteAffectation("mecanique", ["sofia"])).toBe("hors spécialité +25 %");
  });
});

describe("mini-défis et quêtes", () => {
  it("couvre les gestes électriques et mécaniques demandés", () => {
    const ids = MINI_DEFIS.map((defi) => defi.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(defiParId("consignation-elec").correction).toMatch(/Séparation → Condamnation → Identification → VAT/);
    expect(defiParId("consignation-elec").enonce).toMatch(/NF C18-510/);
    expect(defiParId("vat").correction).toMatch(/Auto-test → mesure → auto-test/);
    expect(defiParId("vat").choix.map((choix) => choix.texte).join(" ")).toMatch(/multimètre/);
    expect(defiParId("console-con-m1").enonce).toMatch(/CON-M1|convoyeur/i);
    expect(defiParId("etalon-rem-m2").titre).toMatch(/REM-M2/);
    expect(defiParId("purge-sou-m2").choix.map((choix) => choix.texte).join(" ")).toMatch(/40 bar/);
    expect(defiParId("consignation-meca").titre).toMatch(/mécanique/i);
    expect(defiParId("cle-dyn").enonce).toMatch(/O-DYN/);
    expect(defiParId("palan").correction).toMatch(/CMU 250 kg/);
    expect(defiParId("palan").correction).toMatch(/VGP/);
    expect(defiParId("palan").correction).toMatch(/jamais personne sous la charge/);
    expect(defiParId("usure").correction).toMatch(/2 %/);
    expect(defiParId("usure").correction).toMatch(/lame ou de la brosse/);
    expect(defiPropose("CON-M1", [])).toBe("console-con-m1");
    expect(defiPropose("CON-M1", ["console-con-m1"])).toBe("vat");
    expect(defiPropose("REM-M3", [])).toBe("palan");
  });

  it("laisse les 6 quêtes d'outils et la règle 2/2 strictement intactes", () => {
    expect(QUETES.map((quete) => quete.id)).toEqual(["O-DYN", "O-ETAL", "O-VAT", "O-CONS", "O-PALAN", "O-MULTI"]);
    expect(QUETES.every((quete) => quete.questions.length === 2)).toBe(true);
    expect(createHash("sha256").update(JSON.stringify(QUETES)).digest("hex")).toBe(EMPREINTE_QUETES);
    for (const quete of QUETES) {
      const justes = [quete.questions[0].bonne, quete.questions[1].bonne];
      expect(queteReussie(quete.id, justes)).toBe(true);
      const mauvaise = justes[1] === "A" ? "B" : "A";
      expect(queteReussie(quete.id, [justes[0], mauvaise])).toBe(false);
      expect(queteReussie(quete.id, [justes[0]])).toBe(false);
      expect(queteReussie(quete.id, null)).toBe(false);
    }
  });

  it("fait monter la jauge au mini-défi réussi, sans durée ni note, et reprend la sauvegarde", () => {
    let p = jusquA((partie) => partie.phase === "intervenir" && partie.panne?.defiId != null && !partie.panne.defiClos && (partie.panne.diagnostic === null || partie.panne.diagnostic.etape === "resolu"));
    const defiId = p.panne?.defiId ?? "";
    const domaine = defiParId(defiId).domaine;
    const avant = pointsJauge(domaine, p.competences, p.debloques);
    const notes = p.notesBon.length;
    const depassements = p.notesDepassement.length;
    p = appliquerNiveau2(p, { type: "mini-defi", reponse: "mauvaise" });
    expect(p.panne?.defiClos).toBe(false);
    expect(pointsJauge(domaine, p.competences, p.debloques)).toBe(avant);
    p = appliquerNiveau2(p, { type: "mini-defi", reponse: defiParId(defiId).reponse });
    expect(p.panne?.defiClos).toBe(true);
    expect(p.competences.defis).toContain(defiId);
    expect(pointsJauge(domaine, p.competences, p.debloques)).toBe(avant + 1);
    expect(p.notesBon).toHaveLength(notes);
    expect(p.notesDepassement).toHaveLength(depassements);

    const relu = restaurerPartieN2(JSON.parse(JSON.stringify(p)) as PartieN2);
    expect(relu.competences.defis).toEqual(p.competences.defis);
    expect(relu.panne?.defiClos).toBe(true);

    const rejouee = rejouerNiveau2(p.seedLabel, p.pseudo, p.journal);
    expect(rejouee.competences.defis).toContain(defiId);

    const neuve = demarrerNiveau2(p.seedLabel, p.pseudo);
    expect(neuve.competences).toEqual(competencesInitiales());
    expect(neuve.panne).toBeNull();
  });

  it("compte un diagnostic juste du premier coup dans la jauge du domaine, pas une erreur", () => {
    let p = jusquA((partie) => partie.phase === "intervenir" && partie.tour >= 4 && partie.panne?.diagnostic?.etape === "famille");
    const modeId = p.panne?.modeId ?? "";
    const fiche = ficheDiagnostic(modeId);
    const autre = fiche.famille === "mecanique" ? "electrique" : "mecanique";
    let rate = structuredClone(p);
    rate = appliquerNiveau2(rate, { type: "diagnostic", famille: autre });
    rate = appliquerNiveau2(rate, { type: "diagnostic", famille: fiche.famille });
    rate = appliquerNiveau2(rate, { type: "diagnostic", mode: modeId });
    expect(rate.competences.diagnosticsElec + rate.competences.diagnosticsMeca).toBe(0);

    p = appliquerNiveau2(p, { type: "diagnostic", famille: fiche.famille });
    p = appliquerNiveau2(p, { type: "diagnostic", mode: modeId });
    const compte = fiche.famille === "electrique" ? p.competences.diagnosticsElec : p.competences.diagnosticsMeca;
    expect(compte).toBe(1);
    expect(p.notesBon).toEqual(rate.notesBon);
  });
});

describe("niveau 1", () => {
  it("reste figé", () => {
    const niveau1 = jouer("2026", politiqueReference);
    expect(niveau1.rng).toBe(440014105);
    expect(niveau1.evenements.every((ev) => ev.id_equipement === "REM")).toBe(true);
  });
});
