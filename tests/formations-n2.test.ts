import { describe, expect, it } from "vitest";
import {
  EXEMPLES_EXPERT,
  FORMATIONS_N2,
  apresTentative,
  badgeRequisPourChamp,
  calculerALigne,
  calculerAi,
  calculerAo,
  calculerAoDepuisMdt,
  calculerCoutDefaillance,
  calculerMdt,
  calculerMtbf,
  calculerMttr,
  calculerTrs,
  colonnesBadgesPrevu,
  etatFormationsInitial,
  evaluerSaisieFormation,
  formationAOuvrir,
  formationDuTour,
  formationParId,
  niveauSalaireCosmetique,
  noterFormationProposee,
  obtenirBadge,
  produitDesAo,
  repererGoulot,
  reporterFormation,
  saisieFormation,
  tentativeVierge,
  type EtatFormations,
  type IdFormation,
  type MomentFormation,
} from "../src/sim/formations-n2";
import { evaluerNiveau2, jouerNiveau2, politiqueReferenceN2 } from "../src/sim/partie-niveau2";

function ouvrir(etat: EtatFormations, tour: number, moment: MomentFormation): IdFormation {
  const id = formationAOuvrir(etat, tour, moment);
  if (!id) throw new Error(`aucune formation au tour ${tour} (${moment})`);
  return id;
}

function passer(etat: EtatFormations, tour: number, moment: MomentFormation): EtatFormations {
  const id = ouvrir(etat, tour, moment);
  return noterFormationProposee(reporterFormation(etat, id), id, tour);
}

function reussir(etat: EtatFormations, tour: number, moment: MomentFormation): EtatFormations {
  const id = ouvrir(etat, tour, moment);
  return noterFormationProposee(obtenirBadge(etat, id), id, tour);
}

describe("données des 8 formations", () => {
  it("aligne F1 à F8 sur les tours 1 à 8", () => {
    expect(FORMATIONS_N2.map((formation) => formation.id)).toEqual(["F1", "F2", "F3", "F4", "F5", "F6", "F7", "F8"]);
    expect(FORMATIONS_N2.map((formation) => formation.tour)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    expect(FORMATIONS_N2.map((formation) => formation.moment)).toEqual([
      "avant-goulot",
      "bilan",
      "bilan",
      "bilan",
      "bilan",
      "bilan",
      "bilan",
      "bilan",
    ]);
    expect(FORMATIONS_N2.filter((formation) => formation.format === "rappel").map((formation) => formation.id)).toEqual([
      "F2",
      "F3",
      "F4",
      "F5",
    ]);
    expect(FORMATIONS_N2.filter((formation) => formation.approfondissement).map((formation) => formation.id)).toEqual(["F8"]);
    expect(formationParId("F1").badge).toBe("Œil du goulot");
    expect(formationParId("F8").badge).toBe("Gestionnaire des coûts");
  });

  it("garde les prérequis de l'expert, sans en faire une condition d'ouverture", () => {
    expect(formationParId("F1").prerequis).toEqual([]);
    expect(formationParId("F2").prerequis).toEqual([]);
    expect(formationParId("F3").prerequis).toEqual(["F2"]);
    expect(formationParId("F4").prerequis).toEqual(["F2", "F3"]);
    expect(formationParId("F5").prerequis).toEqual(["F3"]);
    expect(formationParId("F5").prerequisConseilles).toEqual(["F4"]);
    expect(formationParId("F6").prerequis).toEqual(["F5"]);
    expect(formationParId("F7").prerequis).toEqual(["F1"]);
    expect(formationParId("F7").prerequisConseilles).toEqual(["F5"]);
    expect(formationParId("F8").prerequis).toEqual(["F3"]);
  });

  it("prépare la carte, le salaire cosmétique et les colonnes du tableur, sans les brancher", () => {
    expect(badgeRequisPourChamp("ai-REM")).toBe("F4");
    expect(badgeRequisPourChamp("ao-SOU")).toBe("F5");
    expect(badgeRequisPourChamp("aligne")).toBe("F6");
    expect(badgeRequisPourChamp("do")).toBe("F7");
    expect(badgeRequisPourChamp("tp")).toBe("F7");
    expect(badgeRequisPourChamp("tq")).toBe("F7");
    expect(badgeRequisPourChamp("trs")).toBe("F7");
    expect(badgeRequisPourChamp("cout-arret")).toBe("F8");
    expect(badgeRequisPourChamp("mtbf")).toBeNull();
    expect(niveauSalaireCosmetique(0)).toBe(1);
    expect(niveauSalaireCosmetique(1)).toBe(2);
    expect(niveauSalaireCosmetique(8)).toBe(9);
    expect(niveauSalaireCosmetique(9)).toBe(9);
    expect(colonnesBadgesPrevu(["F1", "F2", "F4"])).toEqual({ badgesObtenus: "F1, F2, F4", nombreBadges: 3 });
    expect(colonnesBadgesPrevu([])).toEqual({ badgesObtenus: "", nombreBadges: 0 });
  });
});

describe("formules sur les exemples de l'expert", () => {
  it("F1, le goulot est la plus faible cadence", () => {
    expect(EXEMPLES_EXPERT.f1.map((machine) => machine.cadenceBh)).toEqual([9000, 7500, 8200, 12000]);
    expect(repererGoulot(EXEMPLES_EXPERT.f1)).toEqual({ nom: "B", cadenceBh: 7500, parSemaine: 600000 });
    expect(EXEMPLES_EXPERT.exerciceF1.map((machine) => machine.cadenceBh)).toEqual([14000, 9600, 10500, 11000, 9800]);
    expect(repererGoulot(EXEMPLES_EXPERT.exerciceF1)).toEqual({ nom: "B", cadenceBh: 9600, parSemaine: 768000 });
    expect(saisieFormation("F1", "machine").attendu).toBe("B");
    expect(saisieFormation("F1", "cadence").attendu).toBe(9600);
    expect(saisieFormation("F1", "semaine").attendu).toBe(768000);
    expect(saisieFormation("F1", "cadence").tolerance).toBe(1);
    const cadence = saisieFormation("F1", "cadence");
    expect(evaluerSaisieFormation(cadence, "9601").ok).toBe(true);
    expect(evaluerSaisieFormation(cadence, "9599").ok).toBe(true);
    expect(evaluerSaisieFormation(cadence, "9598").ok).toBe(false);
    expect(evaluerSaisieFormation(cadence, "14000").ok).toBe(false);
    expect(evaluerSaisieFormation(saisieFormation("F1", "machine"), "b").ok).toBe(true);
    expect(evaluerSaisieFormation(saisieFormation("F1", "machine"), "A").ok).toBe(false);
    const piege = evaluerSaisieFormation(saisieFormation("F1", "machine"), "E");
    expect(piege.ok).toBe(false);
    expect(piege.indice).toMatch(/machine E/);
    expect(evaluerSaisieFormation(cadence, "9800").ok).toBe(false);
    expect(evaluerSaisieFormation(cadence, "9800").indice).toMatch(/9 800/);
    expect(evaluerSaisieFormation(saisieFormation("F1", "semaine"), "784000").indice).toMatch(/784 000/);
    expect(EXEMPLES_EXPERT.exerciceF7.cadenceBh).toBe(10000);
  });

  it("F2, MTBF = (Tr − ΣTA) / N", () => {
    expect(EXEMPLES_EXPERT.taExempleF2).toEqual([2, 2]);
    const exemple = calculerMtbf(160, EXEMPLES_EXPERT.taExempleF2);
    expect(exemple).toEqual({ n: 2, sommeTA: 4, sommeTBF: 156, mtbf: 78 });
    expect(EXEMPLES_EXPERT.taExerciceF2).toEqual([2.5, 12.5]);
    const exercice = calculerMtbf(240, EXEMPLES_EXPERT.taExerciceF2);
    expect(exercice).toEqual({ n: 2, sommeTA: 15, sommeTBF: 225, mtbf: 112.5 });
    const saisie = saisieFormation("F2", "mtbf");
    expect(saisie.attendu).toBe(112.5);
    expect(saisie.tolerance).toBe(0.05);
    expect(evaluerSaisieFormation(saisie, "112,5").ok).toBe(true);
    expect(evaluerSaisieFormation(saisie, "112,55").ok).toBe(true);
    expect(evaluerSaisieFormation(saisie, "112,56").ok).toBe(false);
    expect(evaluerSaisieFormation(saisie, "120").ok).toBe(false);
  });

  it("F3, MTTR sans l'attente, MDT avec tout le TA", () => {
    expect(calculerMttr(EXEMPLES_EXPERT.repExempleF3)).toBe(1.5);
    expect(calculerMdt(EXEMPLES_EXPERT.taExempleF2)).toBe(2);
    expect(calculerMttr(EXEMPLES_EXPERT.repExerciceF3)).toBe(2);
    expect(calculerMdt(EXEMPLES_EXPERT.taExerciceF2)).toBe(7.5);
    const mttr = saisieFormation("F3", "mttr");
    const mdt = saisieFormation("F3", "mdt");
    expect(mttr.attendu).toBe(2);
    expect(mdt.attendu).toBe(7.5);
    expect(mttr.tolerance).toBe(0.05);
    expect(evaluerSaisieFormation(mttr, "2").ok).toBe(true);
    expect(evaluerSaisieFormation(mttr, "7,5").ok).toBe(false);
    expect(evaluerSaisieFormation(mdt, "7,5").ok).toBe(true);
  });

  it("F4, Ai = MTBF / (MTBF + MTTR), 98,2 et 98,3 acceptés", () => {
    expect(calculerAi(78, 1.5)).toBeCloseTo(98.1, 1);
    expect(calculerAi(78, 1.5)).toBeCloseTo(98.113207547, 6);
    const exact = calculerAi(112.5, 2);
    expect(exact).toBeCloseTo(98.2533, 4);
    const saisie = saisieFormation("F4", "ai");
    expect(saisie.attendu).toBeCloseTo(98.2533, 6);
    expect(saisie.bornes).toEqual({ min: 98.1533, max: 98.3533 });
    expect(exact).toBeGreaterThan(98.1533);
    expect(exact).toBeLessThan(98.3533);
    expect(evaluerSaisieFormation(saisie, "98,25").ok).toBe(true);
    expect(evaluerSaisieFormation(saisie, "98,2").ok).toBe(true);
    expect(evaluerSaisieFormation(saisie, "98,3").ok).toBe(true);
    expect(evaluerSaisieFormation(saisie, "98,1533").ok).toBe(true);
    expect(evaluerSaisieFormation(saisie, "98,3533").ok).toBe(true);
    expect(evaluerSaisieFormation(saisie, "98,1532").ok).toBe(false);
    expect(evaluerSaisieFormation(saisie, "98,3534").ok).toBe(false);
    expect(evaluerSaisieFormation(saisie, "98,1").ok).toBe(false);
    const cible = evaluerSaisieFormation(saisie, "93,75");
    expect(cible.ok).toBe(false);
    expect(cible.indice).toMatch(/MDT/);
    expect(cible.indice).toMatch(/à la place du MTTR/);
  });

  it("F5, Ao = (Tr − ΣTA) / Tr, et le contrôle par le MDT", () => {
    expect(calculerAo(160, 4)).toBe(97.5);
    expect(calculerAoDepuisMdt(78, 2)).toBe(97.5);
    expect(calculerAo(240, 15)).toBe(93.75);
    expect(calculerAoDepuisMdt(112.5, 7.5)).toBe(93.75);
    expect(calculerAi(112.5, 2) - calculerAo(240, 15)).toBeCloseTo(4.5, 1);
    const saisie = saisieFormation("F5", "ao");
    expect(saisie.attendu).toBe(93.75);
    expect(saisie.tolerance).toBe(0.05);
    expect(evaluerSaisieFormation(saisie, "93,75").ok).toBe(true);
    expect(evaluerSaisieFormation(saisie, "93,80").ok).toBe(true);
    expect(evaluerSaisieFormation(saisie, "93,81").ok).toBe(false);
    expect(evaluerSaisieFormation(saisie, "98,25").ok).toBe(false);
  });

  it("F6, A_ligne par la somme des TA, le produit surestime", () => {
    expect(calculerALigne(160, EXEMPLES_EXPERT.taExempleF6)).toEqual({ sommeTA: 22, aLigne: 86.25 });
    expect(produitDesAo(160, EXEMPLES_EXPERT.taExempleF6)).toBeCloseTo(86.94, 2);
    const exercice = calculerALigne(80, EXEMPLES_EXPERT.taExerciceF6);
    expect(exercice).toEqual({ sommeTA: 13, aLigne: 83.75 });
    expect(produitDesAo(80, EXEMPLES_EXPERT.taExerciceF6)).toBeCloseTo(84.65, 2);
    const saisie = saisieFormation("F6", "aligne");
    expect(saisie.attendu).toBe(83.75);
    expect(saisie.tolerance).toBe(0.1);
    expect(evaluerSaisieFormation(saisie, "83,75").ok).toBe(true);
    expect(evaluerSaisieFormation(saisie, "83,85").ok).toBe(true);
    expect(evaluerSaisieFormation(saisie, "84,65").ok).toBe(false);
  });

  it("F7, TRS = Do × Tp × Tq = Tu / Tr", () => {
    const exemple = calculerTrs(EXEMPLES_EXPERT.f7);
    expect(exemple.tf).toBe(64);
    expect(exemple.do).toBe(80);
    expect(exemple.tn).toBe(57.6);
    expect(exemple.tp).toBe(90);
    expect(exemple.tu).toBe(57.024);
    expect(exemple.tq).toBe(99);
    expect(exemple.trs).toBeCloseTo(71.28, 10);
    const exercice = calculerTrs(EXEMPLES_EXPERT.exerciceF7);
    expect(exercice.tf).toBe(136);
    expect(exercice.do).toBe(85);
    expect(exercice.tn).toBe(122.4);
    expect(exercice.tp).toBe(90);
    expect(exercice.tu).toBe(119.952);
    expect(exercice.tq).toBe(98);
    expect(exercice.trs).toBeCloseTo(74.97, 10);
    expect(exercice.do * exercice.tp * exercice.tq / 10000).toBeCloseTo(74.97, 8);
    expect(saisieFormation("F7", "do").attendu).toBe(85);
    expect(saisieFormation("F7", "tp").attendu).toBe(90);
    expect(saisieFormation("F7", "tq").attendu).toBe(98);
    const trs = saisieFormation("F7", "trs");
    expect(trs.attendu).toBeCloseTo(74.97, 10);
    expect(trs.tolerance).toBe(0.05);
    expect(evaluerSaisieFormation(trs, "74,97").ok).toBe(true);
    expect(evaluerSaisieFormation(trs, "75,02").ok).toBe(true);
    expect(evaluerSaisieFormation(trs, "75,03").ok).toBe(false);
    expect(evaluerSaisieFormation(trs, "91").ok).toBe(false);
    expect(formationParId("F7").encart).toContain("E01");
  });

  it("F8, direct + indirect, et le bilan reste le coût d'arrêt", () => {
    const exemple = calculerCoutDefaillance(EXEMPLES_EXPERT.f8);
    expect(exemple.ta).toBe(4);
    expect(exemple.mo).toBe(140);
    expect(exemple.direct).toBe(590);
    expect(exemple.arret).toBe(4800);
    expect(exemple.rebutsEur).toBe(20);
    expect(exemple.indirect).toBe(4820);
    expect(exemple.total).toBe(5410);
    const exercice = calculerCoutDefaillance(EXEMPLES_EXPERT.exerciceF8);
    expect(exercice.ta).toBe(12.5);
    expect(exercice.mo).toBe(90);
    expect(exercice.direct).toBe(990);
    expect(exercice.arret).toBe(15000);
    expect(exercice.rebutsEur).toBe(40);
    expect(exercice.indirect).toBe(15040);
    expect(exercice.total).toBe(16030);
    const saisie = saisieFormation("F8", "total");
    expect(saisie.attendu).toBe(16030);
    expect(saisie.tolerance).toBe(1);
    expect(evaluerSaisieFormation(saisie, "16030").ok).toBe(true);
    expect(evaluerSaisieFormation(saisie, "16031").ok).toBe(true);
    expect(evaluerSaisieFormation(saisie, "16028").ok).toBe(false);
    expect(evaluerSaisieFormation(saisie, "990").ok).toBe(false);
    expect(formationParId("F8").exercice.messageCle).toContain("coût d'arrêt");
    expect(badgeRequisPourChamp("cout-arret")).toBe("F8");
  });

  it("donne l'erreur type au premier essai, et la réponse au second", () => {
    const saisie = saisieFormation("F2", "mtbf");
    const mauvais = evaluerSaisieFormation(saisie, "120");
    expect(mauvais.indice).toContain("120");
    let tentative = apresTentative(tentativeVierge(), mauvais);
    expect(tentative.resolu).toBe(false);
    expect(tentative.correctionAffichee).toBe(false);
    expect(tentative.message).toContain("120");
    tentative = apresTentative(tentative, mauvais);
    expect(tentative.resolu).toBe(true);
    expect(tentative.correctionAffichee).toBe(true);
    expect(tentative.message).toContain("112,5");
    const juste = apresTentative(tentativeVierge(), evaluerSaisieFormation(saisie, "112,5"));
    expect(juste).toMatchObject({ resolu: true, correctionAffichee: false, message: "Juste." });
  });
});

describe("déclenchement par tour", () => {
  it("ouvre F1 avant le goulot du tour 1, puis F2 à F8 au bilan", () => {
    let etat = etatFormationsInitial();
    expect(formationAOuvrir(etat, 1, "bilan")).toBeNull();
    expect(ouvrir(etat, 1, "avant-goulot")).toBe("F1");
    etat = reussir(etat, 1, "avant-goulot");
    expect(formationAOuvrir(etat, 1, "avant-goulot")).toBeNull();
    expect(formationAOuvrir(etat, 1, "bilan")).toBeNull();
    for (let tour = 2; tour <= 8; tour += 1) {
      const id = `F${tour}` as IdFormation;
      expect(formationDuTour(tour)?.id).toBe(id);
      expect(ouvrir(etat, tour, "bilan")).toBe(id);
      expect(formationAOuvrir(etat, tour, "avant-goulot")).toBeNull();
      etat = reussir(etat, tour, "bilan");
      expect(formationAOuvrir(etat, tour, "bilan")).toBeNull();
    }
    expect(etat.badges).toEqual(["F1", "F2", "F3", "F4", "F5", "F6", "F7", "F8"]);
  });

  it("reporte au bilan suivant sans décaler la formation prévue du tour", () => {
    let etat = etatFormationsInitial();
    etat = passer(etat, 1, "avant-goulot");
    expect(etat.badges).toEqual([]);
    expect(etat.reportees).toEqual(["F1"]);
    expect(formationAOuvrir(etat, 1, "bilan")).toBeNull();
    expect(ouvrir(etat, 2, "bilan")).toBe("F1");
    etat = reussir(etat, 2, "bilan");
    expect(ouvrir(etat, 2, "bilan")).toBe("F2");
    expect(formationDuTour(2)?.tour).toBe(2);
    expect(formationDuTour(3)?.id).toBe("F3");
  });

  it("fait tourner la file si la même formation est passée plusieurs fois", () => {
    let etat = etatFormationsInitial();
    etat = passer(etat, 1, "avant-goulot");
    etat = passer(etat, 2, "bilan");
    expect(ouvrir(etat, 2, "bilan")).toBe("F2");
    etat = passer(etat, 2, "bilan");
    expect(etat.reportees).toEqual(["F1", "F2"]);
    expect(ouvrir(etat, 3, "bilan")).toBe("F1");
    etat = passer(etat, 3, "bilan");
    expect(etat.reportees[0]).toBe("F2");
    expect(ouvrir(etat, 3, "bilan")).toBe("F3");
    etat = reussir(etat, 3, "bilan");
    expect(formationAOuvrir(etat, 3, "bilan")).toBeNull();
    expect(ouvrir(etat, 4, "bilan")).toBe("F2");
    expect(formationDuTour(4)?.id).toBe("F4");
  });

  it("n'entre pas dans le score", () => {
    const partie = jouerNiveau2("2026", politiqueReferenceN2);
    const avant = evaluerNiveau2(partie).score.total;
    let etat = etatFormationsInitial();
    for (const formation of FORMATIONS_N2) etat = obtenirBadge(etat, formation.id);
    expect(evaluerNiveau2(partie).score.total).toBe(avant);
    expect(etat.badges).toHaveLength(8);
    expect(niveauSalaireCosmetique(etat.badges.length)).toBe(9);
  });
});
