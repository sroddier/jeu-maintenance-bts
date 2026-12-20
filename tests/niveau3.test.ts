import { describe, expect, it } from "vitest";
import { photoLigne, type EvenementPhoto } from "../src/sim/ligne-n2";
import { ABSORPTION_H, photoLigneN3, taAbsorbe, taRepercute } from "../src/sim/ligne-n3";
import {
  acheterOVibSemaine1,
  cloturerSemaineN3,
  consommerPourIntervention,
  demarrerMoteurN3,
  passerCommandeN3,
  reglerPointCommande,
} from "../src/sim/moteur-n3";
import {
  EVENEMENTS_ACTIFS_N3,
  NIVEAU_3,
  TECHNICIENS_N3,
  acheterOutilVibratoire,
  budgetInitialN3,
  coutGlobalN3,
  depasseEnveloppeN3,
  evenementActifNiveau3,
  evenementsActifsNiveau3,
  heuresOuvertureNiveau3,
  imputerBonN3,
  preparerBonN3,
  prixOutilVibratoire,
} from "../src/sim/niveau3-regles";
import {
  PIECES_CRITIQUES_N3,
  alertePointCommande,
  calculerPointCommande,
  commandeAutomatiqueN3,
  corrigeCritiquesN3,
  coutPossessionF10,
  coutPossessionSemaineN3,
  evaluerRuptureCritique,
  indicateurCritiquesN3,
  pcCorrige,
  pointCommandePiece,
  quantiteIntervention,
  quantiteStockN3,
  stockInitialN3,
} from "../src/sim/stock-n3";
import { pieceParRef, usine } from "../src/sim/usine";
import { jouer, politiqueReference } from "../src/sim/partie";
import { jouerNiveau2, politiqueReferenceN2 } from "../src/sim/partie-niveau2";

function ev(id: string, ta: number, type = "corrective_immediate"): EvenementPhoto {
  return {
    id_equipement: id,
    type_maintenance: type,
    hors_temps_ouverture: false,
    duree_arret_totale_h: ta,
    duree_reparation_active_h: ta,
    duree_attente_logistique_h: 0,
    cout_direct_eur: 0,
    cout_indirect_eur: ta * 1200,
    cout_total_eur: ta * 1200,
    cout_arret_production_eur: ta * 1200,
    nb_rebuts_bouteilles: 0,
    cout_rebuts_eur: 0,
  };
}

const CORRIGE_PC: Record<(typeof PIECES_CRITIQUES_N3)[number], { pc: number; ss: number; q: number }> = {
  "P-REM-01": { pc: 2, ss: 1, q: 2 },
  "P-REM-02": { pc: 1, ss: 0, q: 1 },
  "P-REM-03": { pc: 1, ss: 0, q: 1 },
  "P-REM-04": { pc: 1, ss: 0, q: 1 },
  "P-BOU-01": { pc: 2, ss: 1, q: 1 },
  "P-FAR-01": { pc: 1, ss: 0, q: 1 },
  "P-CON-02": { pc: 1, ss: 0, q: 1 },
};

describe("niveau 3, budget et paramètres", () => {
  it("pose 8 semaines, 640 h, 3 techniciens, 15 000 € et 7 000 € de plafond", () => {
    expect(NIVEAU_3.nbTours).toBe(8);
    expect(NIVEAU_3.heuresParSemaine).toBe(80);
    expect(NIVEAU_3.heuresOuverture).toBe(640);
    expect(heuresOuvertureNiveau3()).toBe(640);
    expect(TECHNICIENS_N3.map((tech) => tech.prenom)).toEqual(["Sofia", "Lucas", "Wissam"]);
    expect(NIVEAU_3.budgetGlobalEur).toBe(15_000);
    expect(NIVEAU_3.plafondPiecesEur).toBe(7_000);
    expect(NIVEAU_3.pieceHorsPlafond).toBe("P-REM-04");
    expect(prixOutilVibratoire()).toBe(2_500);
    expect(usine.couts.penalite_arret_goulot_eur_par_h).toBe(1_200);
  });

  it("n'active que E01 à E04 et E08 au niveau 3", () => {
    expect([...EVENEMENTS_ACTIFS_N3]).toEqual(["E01", "E02", "E03", "E04", "E08"]);
    expect(evenementsActifsNiveau3().map((e) => e.id_evenement)).toEqual(["E01", "E02", "E03", "E04", "E08"]);
    expect(evenementActifNiveau3("E05")).toBe(false);
    expect(evenementActifNiveau3("E06")).toBe(false);
    expect(evenementActifNiveau3("E07")).toBe(false);
    expect(usine.evenements.liste.find((e) => e.id_evenement === "E03")?.probabilite).toBe(0.1);
    expect(usine.evenements.liste.find((e) => e.id_evenement === "E04")?.probabilite).toBe(0.03);
    expect(usine.evenements.liste.find((e) => e.id_evenement === "E01")?.max_par_partie).toBe(1);
  });

  it("compte O-VIB hors enveloppe de 15 000 € et dans le coût global", () => {
    let budget = budgetInitialN3();
    const tropTot = acheterOutilVibratoire(budget, 2);
    expect(tropTot.ok).toBe(false);
    const achat = acheterOutilVibratoire(budget, 1);
    expect(achat.ok).toBe(true);
    expect(achat.prixEur).toBe(2_500);
    budget = achat.budget;
    expect(budget.oVibAchete).toBe(true);
    expect(budget.investissementOutilEur).toBe(2_500);
    expect(budget.enveloppeEur).toBe(0);
    expect(depasseEnveloppeN3(budget.enveloppeEur)).toBe(false);

    const bon = preparerBonN3(0, [{ ref: "P-BOU-01", qte: 1, delai: "standard" }], []);
    budget = imputerBonN3(budget, bon);
    expect(budget.enveloppeEur).toBe(900 + 50);
    expect(budget.cumulPiecesEur).toBe(900);
    expect(budget.investissementOutilEur).toBe(2_500);

    const moto = preparerBonN3(budget.cumulPiecesEur, [{ ref: "P-REM-04", qte: 1, delai: "standard" }], []);
    expect(moto.lignes[0]?.comptePlafond).toBe(0);
    budget = imputerBonN3(budget, moto);
    expect(budget.cumulPiecesEur).toBe(900);
    expect(budget.enveloppeEur).toBe(900 + 50 + 5_750 + 50);

    budget = { ...budget, possessionCumuleeEur: 184 };
    expect(coutGlobalN3(budget, 1_000)).toBe(1_000 + 100 + 184 + 2_500);
  });

  it("laisse le plafond pièces à 7 000 € hors P-REM-04", () => {
    const bon = preparerBonN3(6_900, [{ ref: "P-REM-01", qte: 8, delai: "standard" }], []);
    expect(bon.lignes[0]?.depasse).toBe(true);
    expect(bon.lignes[0]?.acceptee).toBe(false);
    const ok = preparerBonN3(6_900, [{ ref: "P-REM-04", qte: 1, delai: "standard" }], []);
    expect(ok.lignes[0]?.acceptee).toBe(true);
    expect(ok.cumulPieces).toBe(6_900);
  });
});

describe("niveau 3, point de commande des 7 critiques", () => {
  it("applique R = ⌈D/2⌉, PC = max(⌈c(D+R)⌉, q_inter, 1) et SS = PC − ⌈cD⌉", () => {
    expect(calculerPointCommande(0.8, 1, 1)).toEqual({ c: 0.8, d: 1, r: 1, qInter: 1, pc: 2, ss: 1 });
    expect(calculerPointCommande(0.25, 4, 1)).toEqual({ c: 0.25, d: 4, r: 2, qInter: 1, pc: 2, ss: 1 });
    expect(calculerPointCommande(0.6068, 1, 2).pc).toBe(2);
  });

  it("retrouve le corrigé exact des 7 pièces critiques", () => {
    const corrige = corrigeCritiquesN3();
    expect(corrige.map((ligne) => ligne.ref)).toEqual([...PIECES_CRITIQUES_N3]);
    for (const ligne of corrige) {
      const attendu = CORRIGE_PC[ligne.ref];
      expect(ligne.pc).toBe(attendu.pc);
      expect(ligne.ss).toBe(attendu.ss);
      expect(ligne.qInter).toBe(attendu.q);
      expect(pieceParRef(ligne.ref).point_commande_calcule).toBe(attendu.pc);
      expect(pieceParRef(ligne.ref).stock_securite).toBe(attendu.ss);
      expect(quantiteIntervention(ligne.ref)).toBe(attendu.q);
    }
    expect(pcCorrige("P-REM-01")).toBe(2);
    expect(pointCommandePiece(pieceParRef("P-REM-04")).pc).toBe(1);
  });

  it("alerte dès que stock ≤ PC et ne commande jamais toute seule", () => {
    expect(commandeAutomatiqueN3()).toBe(false);
    expect(alertePointCommande(2, 2)).toBe(true);
    expect(alertePointCommande(3, 2)).toBe(false);
    expect(alertePointCommande(0, 1)).toBe(true);
    let etat = demarrerMoteurN3();
    etat = reglerPointCommande(etat, "P-REM-01", 2);
    expect(quantiteStockN3(etat.stock, "P-REM-01")).toBe(10);
    const avant = etat.budget.enveloppeEur;
    etat = passerCommandeN3(etat, []);
    expect(etat.budget.enveloppeEur).toBe(avant);
    expect(quantiteStockN3(etat.stock, "P-REM-01")).toBe(10);
  });

  it("affiche Critiques 7/7 avec pastille orange sous le PC et rouge en rupture", () => {
    const stock = stockInitialN3();
    const pcParRef = Object.fromEntries(PIECES_CRITIQUES_N3.map((ref) => [ref, pcCorrige(ref)]));
    const indicateur = indicateurCritiquesN3(stock, {
      pcParRef,
      surveillanceOVib: true,
      casseRemM3: false,
      interventionProgrammeeRemM3: false,
      tour: 1,
    });
    expect(indicateur.libelle).toBe("Critiques 7/7");
    expect(indicateur.pieces).toHaveLength(7);
    const bou = indicateur.pieces.find((ligne) => ligne.ref === "P-BOU-01");
    expect(bou?.stock).toBe(1);
    expect(bou?.pc).toBe(2);
    expect(bou?.pastille).toBe("orange");
    const rem04 = indicateur.pieces.find((ligne) => ligne.ref === "P-REM-04");
    expect(rem04?.stock).toBe(0);
    expect(rem04?.pastille).not.toBe("rouge");
    const casse = indicateurCritiquesN3(stock, {
      pcParRef,
      surveillanceOVib: true,
      casseRemM3: true,
      interventionProgrammeeRemM3: false,
      tour: 4,
    });
    expect(casse.pieces.find((ligne) => ligne.ref === "P-REM-04")?.pastille).toBe("rouge");
  });
});

describe("niveau 3, possession 0,4 %/semaine", () => {
  it("facture 23 € pour un P-REM-04 et 184 € sur 8 semaines", () => {
    expect(NIVEAU_3.tauxPossessionParSemaine).toBe(0.004);
    expect(coutPossessionF10(2, 0, 5_750)).toBe(23);
    expect(coutPossessionSemaineN3([{ ref: "P-REM-04", qte: 1, prixUnitaire: 5_750 }])).toBe(23);
    let etat = demarrerMoteurN3();
    etat = {
      ...etat,
      stock: etat.stock.map((lot) => (lot.ref === "P-REM-04" ? { ...lot, qte: 1 } : { ...lot, qte: 0 })),
    };
    for (let i = 0; i < 8; i += 1) etat = cloturerSemaineN3(etat);
    expect(etat.budget.possessionCumuleeEur).toBe(184);
    expect(coutGlobalN3(etat.budget, 0)).toBe(184);
  });

  it("intègre la possession du stock initial dans le coût global, hors enveloppe", () => {
    const possession = coutPossessionSemaineN3(stockInitialN3());
    expect(possession).toBeGreaterThan(0);
    let etat = demarrerMoteurN3();
    const enveloppe = etat.budget.enveloppeEur;
    etat = cloturerSemaineN3(etat);
    expect(etat.budget.possessionCumuleeEur).toBe(possession);
    expect(etat.budget.enveloppeEur).toBe(enveloppe);
  });
});

describe("niveau 3, rupture critique et garde-fous", () => {
  const base = {
    surveillanceOVib: false,
    casseRemM3: false,
    interventionProgrammeeRemM3: false,
    cause: null,
    pcRegle: 1,
    pcCorrige: 1,
    commandeDesQueStockSousPc: false,
  };

  it("arrête la partie dès qu'une critique manque pour l'intervention", () => {
    const rem01 = evaluerRuptureCritique({
      ...base,
      tour: 4,
      ref: "P-REM-01",
      stockDisponible: 1,
      quantiteRequise: 2,
      pcRegle: 2,
      pcCorrige: 2,
    });
    expect(rem01.rupture).toBe(true);
    expect(rem01.arretImmediat).toBe(true);

    const assez = evaluerRuptureCritique({
      ...base,
      tour: 4,
      ref: "P-REM-01",
      stockDisponible: 2,
      quantiteRequise: 2,
      pcRegle: 2,
      pcCorrige: 2,
    });
    expect(assez.rupture).toBe(false);

    let etat = demarrerMoteurN3();
    etat = consommerPourIntervention(etat, "P-FAR-01", 1);
    expect(quantiteStockN3(etat.stock, "P-FAR-01")).toBe(0);
    expect(etat.partieArretee).toBe(false);
    expect(etat.dernierVerdict?.rupture).toBe(false);
    etat = consommerPourIntervention(etat, "P-FAR-01", 1);
    expect(etat.partieArretee).toBe(true);
    expect(etat.dernierVerdict?.arretImmediat).toBe(true);
  });

  it("n'arrête pas P-REM-03 avant la livraison possible d'une commande de semaine 1", () => {
    expect(pieceParRef("P-REM-03").stock_initial).toBe(0);
    expect(pieceParRef("P-REM-03").delai_semaines).toBe(3);
    for (const tour of [1, 2, 3]) {
      const verdict = evaluerRuptureCritique({
        ...base,
        tour,
        ref: "P-REM-03",
        stockDisponible: 0,
        quantiteRequise: 1,
      });
      expect(verdict.rupture).toBe(true);
      expect(verdict.arretImmediat).toBe(false);
      expect(verdict.gardeFou).toBe(1);
    }
    const tropTard = evaluerRuptureCritique({
      ...base,
      tour: 4,
      ref: "P-REM-03",
      stockDisponible: 0,
      quantiteRequise: 1,
    });
    expect(tropTard.arretImmediat).toBe(true);
    expect(tropTard.gardeFou).toBeNull();
  });

  it("n'impute pas de rupture P-REM-04 tant que REM-M3 est sous O-VIB sans casse", () => {
    expect(pieceParRef("P-REM-04").stock_initial).toBe(0);
    const sousVeille = evaluerRuptureCritique({
      ...base,
      tour: 3,
      ref: "P-REM-04",
      stockDisponible: 0,
      quantiteRequise: 1,
      surveillanceOVib: true,
    });
    expect(sousVeille.arretImmediat).toBe(false);
    expect(sousVeille.gardeFou).toBe(2);

    const casse = evaluerRuptureCritique({
      ...base,
      tour: 3,
      ref: "P-REM-04",
      stockDisponible: 0,
      quantiteRequise: 1,
      surveillanceOVib: true,
      casseRemM3: true,
    });
    expect(casse.arretImmediat).toBe(true);

    const programmee = evaluerRuptureCritique({
      ...base,
      tour: 7,
      ref: "P-REM-04",
      stockDisponible: 0,
      quantiteRequise: 1,
      surveillanceOVib: true,
      interventionProgrammeeRemM3: true,
    });
    expect(programmee.arretImmediat).toBe(true);

    const sansOutil = evaluerRuptureCritique({
      ...base,
      tour: 3,
      ref: "P-REM-04",
      stockDisponible: 0,
      quantiteRequise: 1,
      surveillanceOVib: false,
    });
    expect(sansOutil.arretImmediat).toBe(true);
  });

  it("excuse la rupture E03/E04 si le PC est au corrigé et la commande part dès l'alerte", () => {
    const excusee = evaluerRuptureCritique({
      ...base,
      tour: 5,
      ref: "P-BOU-01",
      stockDisponible: 0,
      quantiteRequise: 1,
      cause: "e03",
      pcRegle: 2,
      pcCorrige: 2,
      commandeDesQueStockSousPc: true,
    });
    expect(excusee.rupture).toBe(true);
    expect(excusee.excusee).toBe(true);
    expect(excusee.arretImmediat).toBe(false);
    expect(excusee.arbitrage).toBe("express_ou_attente");
    expect(excusee.gardeFou).toBe(3);

    const e04 = evaluerRuptureCritique({
      ...base,
      tour: 5,
      ref: "P-CON-02",
      stockDisponible: 0,
      quantiteRequise: 1,
      cause: "e04",
      pcRegle: 1,
      pcCorrige: 1,
      commandeDesQueStockSousPc: true,
    });
    expect(e04.excusee).toBe(true);
    expect(e04.arretImmediat).toBe(false);

    const pcTropBas = evaluerRuptureCritique({
      ...base,
      tour: 5,
      ref: "P-BOU-01",
      stockDisponible: 0,
      quantiteRequise: 1,
      cause: "e03",
      pcRegle: 1,
      pcCorrige: 2,
      commandeDesQueStockSousPc: true,
    });
    expect(pcTropBas.arretImmediat).toBe(true);
    expect(pcTropBas.excusee).toBe(false);

    const commandeTardive = evaluerRuptureCritique({
      ...base,
      tour: 5,
      ref: "P-BOU-01",
      stockDisponible: 0,
      quantiteRequise: 1,
      cause: "e04",
      pcRegle: 2,
      pcCorrige: 2,
      commandeDesQueStockSousPc: false,
    });
    expect(commandeTardive.arretImmediat).toBe(true);
  });

  it("mémorise la commande passée le tour de l'alerte", () => {
    let etat = demarrerMoteurN3();
    etat = reglerPointCommande(etat, "P-BOU-01", 2);
    expect(quantiteStockN3(etat.stock, "P-BOU-01")).toBe(1);
    expect(etat.tourAlerte["P-BOU-01"]).toBe(1);
    etat = passerCommandeN3(etat, [{ ref: "P-BOU-01", qte: 1, delai: "standard" }]);
    expect(etat.commandeDesAlerte["P-BOU-01"]).toBe(true);
  });
});

describe("niveau 3, accumulations 10 min et A_ligne", () => {
  it("absorbe 10 min hors remplisseuse et garde le TA intégral sur REM", () => {
    expect(ABSORPTION_H).toBeCloseTo(10 / 60, 10);
    expect(taRepercute("ETI", 10 / 60)).toBe(0);
    expect(taRepercute("ETI", 0.1)).toBe(0);
    expect(taAbsorbe("BOU", 0.1)).toBeCloseTo(0.1, 10);
    expect(taRepercute("BOU", 0.5)).toBeCloseTo(0.5 - 10 / 60, 10);
    expect(taRepercute("REM", 0.1)).toBe(0.1);
    expect(taRepercute("REM", 2)).toBe(2);
    expect(taAbsorbe("REM", 2)).toBe(0);
  });

  it("laisse l'Ao machine inchangé et calcule A_ligne sur les TA répercutés", () => {
    const evenements = [ev("REM", 2), ev("ETI", 0.1), ev("BOU", 0.5)];
    const n3 = photoLigneN3(evenements, 80);
    const n2 = photoLigne(evenements, 80);
    expect(n3.parMachine.REM?.Ao).toBeCloseTo(n2.parMachine.REM?.Ao ?? 0, 10);
    expect(n3.parMachine.ETI?.Ao).toBeCloseTo(((80 - 0.1) / 80) * 100, 10);
    expect(n3.parMachine.BOU?.Ao).toBeCloseTo(((80 - 0.5) / 80) * 100, 10);
    expect(n3.parMachine.REM?.Ao).toBeCloseTo(((80 - 2) / 80) * 100, 10);
    const repercuteBou = 0.5 - 10 / 60;
    expect(n3.sommeTaRem).toBe(2);
    expect(n3.sommeTaRepercuteHorsRem).toBeCloseTo(repercuteBou, 10);
    expect(n3.aLigne).toBeCloseTo(((80 - 2 - repercuteBou) / 80) * 100, 10);
    expect(n3.aLigne).not.toBeCloseTo(n3.parMachine.REM?.Ao ?? 0, 5);
    expect(n2.aLigne).toBeCloseTo(((80 - 2 - 0.1 - 0.5) / 80) * 100, 10);
    expect(n3.aLigne).toBeGreaterThan(n2.aLigne);
  });

  it("répercute Tf, Do, TRS et le coût 1 200 €/h sur les seuls arrêts de ligne", () => {
    const evenements = [ev("REM", 2), ev("ETI", 0.1), ev("BOU", 0.5), ev("LIGNE", 1, "arret_induit_externe")];
    const n3 = photoLigneN3(evenements, 80);
    const n2 = photoLigne(evenements, 80);
    const heuresLigne = 2 + (0.5 - 10 / 60);
    expect(n3.tf).toBeCloseTo(80 - heuresLigne - 1, 10);
    expect(n3.do).toBeCloseTo((n3.tf / 80) * 100, 10);
    expect(n3.trs).toBeCloseTo((n3.bonnes / n3.cadence / 80) * 100, 10);
    expect(n3.tf).toBeGreaterThan(n2.tf);
    expect(n3.do).toBeGreaterThan(n2.do);
    expect(n3.trs).toBeGreaterThan(n2.trs);
    expect(n3.coutArret).toBeCloseTo((heuresLigne + 1) * 1_200, 6);
    expect(n3.heuresCoupure).toBe(1);
    expect(n3.aLigne).toBeCloseTo(((80 - heuresLigne) / 80) * 100, 10);
  });
});

describe("niveau 3, non-régression et usine figée", () => {
  it("ne touche pas usine.json et laisse les niveaux 1 et 2 jouables", () => {
    expect(usine.meta.version).toBe("1.0");
    expect(pieceParRef("P-REM-03").stock_initial).toBe(0);
    expect(pieceParRef("P-REM-04").prix_unitaire_eur).toBe(5_750);
    const n1 = jouer("2026", politiqueReference);
    expect(n1.evenements.every((item) => item.id_equipement === "REM")).toBe(true);
    const n2 = jouerNiveau2("2026", politiqueReferenceN2);
    expect(n2.phase).toBe("termine");
    expect(n2.tour).toBe(8);
  });

  it("achète O-VIB en semaine 1 dans le moteur, hors enveloppe", () => {
    let etat = demarrerMoteurN3();
    expect(etat.budget.oVibAchete).toBe(false);
    etat = acheterOVibSemaine1(etat);
    expect(etat.budget.oVibAchete).toBe(true);
    expect(etat.surveillanceOVib).toBe(true);
    expect(etat.budget.enveloppeEur).toBe(0);
    expect(etat.budget.investissementOutilEur).toBe(2_500);
  });
});
