import { describe, expect, it } from "vitest";
import {
  DIAGNOSTICS,
  PENALITE_DIAGNOSTIC_H,
  TOUR_DIAGNOSTIC,
  choixDiagnostic,
  diagnosticActif,
  ficheDiagnostic,
  supplementDiagnostic,
  texteChoixDiagnostic,
} from "../src/sim/diagnostic-n2";
import { indicateursEquipement } from "../src/sim/indicateurs";
import {
  appliquerNiveau2,
  demarrerNiveau2,
  evaluerNiveau2,
  jouerNiveau2,
  politiqueReferenceN2,
  restaurerPartieN2,
  rejouerNiveau2,
  type PartieN2,
} from "../src/sim/partie-niveau2";
import { jouer, politiqueReference } from "../src/sim/partie";
import { heuresParSemaine, usine } from "../src/sim/usine";
import type { FamilleDiagnostic } from "../src/sim/diagnostic-n2";

const ATTENDU: readonly [string, FamilleDiagnostic, readonly [string, string], RegExp][] = [
  ["SOU-M1", "electrique", ["SOU-M2", "blocage mécanique carrousel souffleuse"], /pyromètre/i],
  ["SOU-M2", "mecanique", ["SOU-M1", "REM-M2"], /40 bar/i],
  ["REM-M1", "mecanique", ["REM-M2", "REM-M3"], /fuite visible/i],
  ["REM-M2", "electrique", ["REM-M1", "BOU-M2"], /sans fuite externe/i],
  ["REM-M3", "mecanique", ["REM-M2", "CON-M2"], /grognement/i],
  ["BOU-M1", "mecanique", ["BOU-M2", "REM-M1"], /couple hors tolérance/i],
  ["BOU-M2", "mecanique", ["BOU-M1", "CON-M1"], /goulotte/i],
  ["ETI-M1", "electrique", ["ETI-M2", "CON-M1"], /top de détection/i],
  ["ETI-M2", "mecanique", ["ETI-M1", "FAR-M2"], /sans alarme/i],
  ["FAR-M1", "electrique", ["FAR-M2", "SOU-M1"], /tunnel de rétraction/i],
  ["FAR-M2", "mecanique", ["FAR-M1", "ETI-M2"], /température du tunnel normale/i],
  ["CON-M1", "electrique", ["CON-M2", "BOU-M2"], /variateur/i],
  ["CON-M2", "mecanique", ["CON-M1", "REM-M3"], /saut de maillon/i],
];

function specialiteUsine(modeId: string): string {
  const mode = usine.equipements.flatMap((eq) => eq.modes).find((item) => item.id_mode === modeId);
  if (!mode) throw new Error(modeId);
  return mode.specialite;
}

function premierePanne(tourMin: number, margeHeure = 0): PartieN2 {
  let p = demarrerNiveau2("2026", "Nora L.");
  let garde = 0;
  while (p.phase !== "termine" && garde < 800) {
    const finSemaine = p.semaineDebut + 80;
    const marge = p.panne ? finSemaine - p.panne.heure : 0;
    if (p.phase === "intervenir" && p.tour >= tourMin && p.panne && marge > margeHeure) return p;
    p = appliquerNiveau2(p, politiqueReferenceN2(p));
    if (p.erreur) throw new Error(p.erreur);
    garde += 1;
  }
  throw new Error(`aucune panne au tour ${tourMin}`);
}

function conclurePanne(p: PartieN2): PartieN2 {
  const avant = p.evenements.length;
  let garde = 0;
  while (p.evenements.length === avant && p.phase !== "termine" && garde < 8) {
    p = appliquerNiveau2(p, politiqueReferenceN2(p));
    if (p.erreur) throw new Error(p.erreur);
    garde += 1;
  }
  return p;
}

describe("catalogue des 13 modes", () => {
  it("donne à chaque mode sa famille, ses symptômes et deux distracteurs distincts", () => {
    expect(DIAGNOSTICS).toHaveLength(13);
    expect(TOUR_DIAGNOSTIC).toBe(4);
    expect(new Set(DIAGNOSTICS.map((fiche) => fiche.modeId)).size).toBe(13);
    for (const [modeId, famille, distracteurs, symptome] of ATTENDU) {
      const fiche = ficheDiagnostic(modeId);
      expect(fiche.famille).toBe(famille);
      expect(fiche.famille).toBe(specialiteUsine(modeId));
      expect(fiche.distracteurs).toEqual(distracteurs);
      expect(new Set([modeId, ...fiche.distracteurs]).size).toBe(3);
      expect(fiche.symptomes).toMatch(symptome);
      expect(fiche.symptomes).not.toContain(modeId);
      expect(fiche.indiceFamille).not.toContain(modeId);
      expect(fiche.indiceMode).not.toContain(modeId);
      for (const choix of choixDiagnostic(modeId, "catalogue")) {
        expect(choix.texte).not.toContain(modeId);
        expect(texteChoixDiagnostic(choix.id)).toBe(choix.texte);
      }
    }
  });

  it("mélange les trois hypothèses de façon stable pour une même graine et un même événement", () => {
    const cle = "2026:SOU-M1:12.5";
    expect(choixDiagnostic("SOU-M1", cle)).toEqual(choixDiagnostic("SOU-M1", cle));
    const ordres = new Set<string>();
    for (let i = 0; i < 16; i++) {
      ordres.add(choixDiagnostic("REM-M1", `graine-${i}:REM-M1:3`).map((choix) => choix.id).join("|"));
    }
    expect(ordres.size).toBeGreaterThan(1);
  });
});

describe("déclenchement et temps", () => {
  it("ne demande aucun diagnostic pendant les semaines 1 à 3", () => {
    let p = demarrerNiveau2("2026", "Nora L.");
    let vues = 0;
    let garde = 0;
    while (p.tour < TOUR_DIAGNOSTIC && p.phase !== "termine" && garde < 400) {
      if (p.phase === "intervenir" && p.panne) {
        vues += 1;
        expect(p.panne.diagnostic).toBeNull();
        expect(diagnosticActif(p.tour, p.panne.modeId)).toBe(false);
        expect(p.recit.at(-1)?.texte ?? "").not.toMatch(/symptômes sont à identifier/);
      }
      p = appliquerNiveau2(p, politiqueReferenceN2(p));
      if (p.erreur) throw new Error(p.erreur);
      garde += 1;
    }
    expect(vues).toBeGreaterThan(0);
    expect(p.tour).toBeGreaterThanOrEqual(TOUR_DIAGNOSTIC);
  });

  it("ouvre le diagnostic dès la semaine 4, sans montrer le code de mode", () => {
    const p = premierePanne(TOUR_DIAGNOSTIC);
    expect(p.panne?.diagnostic?.etape).toBe("famille");
    expect(p.panne?.diagnostic?.erreur).toBe(false);
    const ligne = p.recit.find((item) => item.texte.includes("symptômes sont à identifier"));
    expect(ligne?.texte ?? "").not.toContain(p.panne?.modeId);
  });

  it("ajoute 0 h si le diagnostic est juste du premier coup, et 0,25 h plafonné après une ou plusieurs erreurs", () => {
    const depart = premierePanne(TOUR_DIAGNOSTIC, 6);
    const modeId = depart.panne?.modeId ?? "";
    const fiche = ficheDiagnostic(modeId);
    const autreFamille: FamilleDiagnostic = fiche.famille === "mecanique" ? "electrique" : "mecanique";
    const tr = depart.tour * heuresParSemaine();

    let bon = structuredClone(depart);
    bon = appliquerNiveau2(bon, { type: "diagnostic", famille: fiche.famille });
    bon = appliquerNiveau2(bon, { type: "diagnostic", mode: modeId });
    expect(supplementDiagnostic(bon.panne?.diagnostic)).toBe(0);
    expect(bon.notesBon).toEqual(depart.notesBon);
    expect(bon.notesDepassement).toEqual(depart.notesDepassement);
    bon = conclurePanne(bon);

    let une = structuredClone(depart);
    une = appliquerNiveau2(une, { type: "diagnostic", famille: autreFamille });
    expect(une.panne?.diagnostic?.etape).toBe("famille");
    expect(une.panne?.diagnostic?.erreur).toBe(true);
    une = appliquerNiveau2(une, { type: "diagnostic", famille: fiche.famille });
    une = appliquerNiveau2(une, { type: "diagnostic", mode: modeId });
    expect(supplementDiagnostic(une.panne?.diagnostic)).toBe(PENALITE_DIAGNOSTIC_H);
    une = conclurePanne(une);

    let deux = structuredClone(depart);
    deux = appliquerNiveau2(deux, { type: "diagnostic", famille: fiche.famille });
    deux = appliquerNiveau2(deux, { type: "diagnostic", mode: fiche.distracteurs[0] });
    deux = appliquerNiveau2(deux, { type: "diagnostic", mode: fiche.distracteurs[1] });
    expect(deux.panne?.diagnostic?.etape).toBe("resolu");
    expect(supplementDiagnostic(deux.panne?.diagnostic)).toBe(PENALITE_DIAGNOSTIC_H);
    deux = conclurePanne(deux);

    const evBon = [...bon.evenements].reverse().find((ev) => ev.id_mode_defaillance === modeId && ev.type_maintenance.startsWith("corrective"));
    const evUne = [...une.evenements].reverse().find((ev) => ev.id_mode_defaillance === modeId && ev.type_maintenance.startsWith("corrective"));
    const evDeux = [...deux.evenements].reverse().find((ev) => ev.id_mode_defaillance === modeId && ev.type_maintenance.startsWith("corrective"));
    if (!evBon || !evUne || !evDeux) throw new Error("événement manquant");
    expect(evUne.duree_detection_h).toBeCloseTo(evBon.duree_detection_h + PENALITE_DIAGNOSTIC_H, 4);
    expect(evDeux.duree_detection_h).toBeCloseTo(evBon.duree_detection_h + PENALITE_DIAGNOSTIC_H, 4);
    expect(evUne.duree_reparation_active_h).toBeCloseTo(evBon.duree_reparation_active_h, 4);
    expect(evDeux.duree_reparation_active_h).toBeCloseTo(evBon.duree_reparation_active_h, 4);
    expect(evUne.duree_arret_totale_h).toBeCloseTo(evBon.duree_arret_totale_h + PENALITE_DIAGNOSTIC_H, 4);
    expect(evDeux.duree_arret_totale_h).toBeCloseTo(evBon.duree_arret_totale_h + PENALITE_DIAGNOSTIC_H, 4);

    const indBon = indicateursEquipement(bon.evenements, evBon.id_equipement, tr);
    const indUne = indicateursEquipement(une.evenements, evUne.id_equipement, tr);
    expect(indUne.MTTR).toBeCloseTo(indBon.MTTR ?? 0, 4);
    expect(indUne.sommeTA).toBeCloseTo(indBon.sommeTA + PENALITE_DIAGNOSTIC_H, 4);
    expect(indUne.MDT).toBeCloseTo((indBon.MDT ?? 0) + PENALITE_DIAGNOSTIC_H / indBon.N, 4);
    expect(une.notesBon).toEqual(bon.notesBon);
    expect(une.notesDepassement).toEqual(bon.notesDepassement);
  });

  it("ne crée pas de pénalité de note : la politique de référence, juste du premier coup, garde les 18 points à 0 sans badge", () => {
    const partie = jouerNiveau2("2026", politiqueReferenceN2);
    expect(partie.phase).toBe("termine");
    expect(evaluerNiveau2(partie).score.pointsCalculs).toBe(0);
    expect(evaluerNiveau2(partie).score.pointsBon + evaluerNiveau2(partie).score.pointsDepassement).toBeLessThanOrEqual(7);
  });
});

describe("sauvegarde et niveau 1", () => {
  it("reprend un diagnostic en cours, le rejoue depuis le journal, et le remet à zéro pour une nouvelle partie", () => {
    let p = premierePanne(TOUR_DIAGNOSTIC);
    const fiche = ficheDiagnostic(p.panne?.modeId ?? "");
    const autre: FamilleDiagnostic = fiche.famille === "mecanique" ? "electrique" : "mecanique";
    p = appliquerNiveau2(p, { type: "diagnostic", famille: autre });
    expect(p.panne?.diagnostic?.erreur).toBe(true);

    const relu = restaurerPartieN2(JSON.parse(JSON.stringify(p)) as PartieN2);
    expect(relu.phase).toBe("intervenir");
    expect(relu.panne?.diagnostic).toEqual(p.panne?.diagnostic);
    expect(relu.panne?.modeId).toBe(p.panne?.modeId);

    const rejouee = rejouerNiveau2(p.seedLabel, p.pseudo, p.journal);
    expect(rejouee.panne?.diagnostic?.etape).toBe("famille");
    expect(rejouee.panne?.diagnostic?.erreur).toBe(true);
    expect(rejouee.panne?.diagnostic?.essaisFamille).toBe(1);

    const sans = JSON.parse(JSON.stringify(p)) as PartieN2;
    if (sans.panne) delete (sans.panne as { diagnostic?: unknown }).diagnostic;
    expect(restaurerPartieN2(sans).panne?.diagnostic).toBeNull();

    const neuve = demarrerNiveau2(p.seedLabel, p.pseudo);
    expect(neuve.panne).toBeNull();
    expect(neuve.journal).toEqual([]);
  });

  it("laisse le niveau 1 figé", () => {
    const niveau1 = jouer("2026", politiqueReference);
    expect(niveau1.evenements.every((ev) => ev.id_equipement === "REM")).toBe(true);
    expect(niveau1.rng).toBe(440014105);
    expect(niveau1.phase).toBe("termine");
  });
});
