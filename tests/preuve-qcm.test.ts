import { describe, expect, it } from "vitest";
import { photoExerciceLigne } from "../src/sim/exercice-ligne";
import { appliquerBadgesAuxChamps, champsPourJustesse } from "../src/sim/formations-n2";
import { ORDRE_LIGNE, type PhotoLigne } from "../src/sim/ligne-n2";
import {
  FORMULE_POINTS_CALCULS,
  SEUIL_LECTURE_PT,
  aiCalculable,
  creditQcm,
  genererQcmLecture,
  preuvesApresCloture,
  type ContexteLecture,
  type EvenementLecture,
  type QcmLecture,
} from "../src/sim/lecture-qcm";
import { calculerScoreNiveau2, ratioCalculs } from "../src/sim/niveau2-regles";
import {
  appliquerNiveau2,
  creditsIndicateurs,
  demarrerNiveau2,
  jouerNiveau2,
  politiqueReferenceN2,
  restaurerPartieN2,
  rejouerNiveau2,
  type PartieN2,
} from "../src/sim/partie-niveau2";
import { jouer, politiqueReference } from "../src/sim/partie";
import { MENTION_PREUVE_GMAO, nouveauChampCalcul, toleranceChamp, type ChampCalcul } from "../src/sim/saisie-niveau2";
import type { Indicateurs } from "../src/sim/types";

function machine(partiel: Partial<Indicateurs> = {}): Indicateurs {
  return {
    N: 0,
    sommeTA: 0,
    sommeReparation: 0,
    sommeAttente: 0,
    sommeTBF: 80,
    MTBF: null,
    MTTR: null,
    MDT: null,
    Ao: 100,
    Ai: null,
    coutDirect: 0,
    coutIndirect: 0,
    coutTotal: 0,
    ...partiel,
  };
}

function photo(partiel: Partial<PhotoLigne> = {}): PhotoLigne {
  const parMachine: PhotoLigne["parMachine"] = {};
  for (const id of ORDRE_LIGNE) parMachine[id] = machine();
  const { parMachine: remplace, ...reste } = partiel;
  return {
    tr: 80,
    sommeTA: 0,
    heuresCoupure: 0,
    heuresArretLigne: 0,
    aLigne: 90,
    produitAo: 96,
    tf: 72,
    cadence: 10_000,
    produites: 1000,
    rebuts: 0,
    bonnes: 1000,
    do: 80,
    tp: 95,
    tq: 99,
    trs: 75,
    moyenneTaux: 91,
    coutArret: 0,
    rebutsEur: 0,
    ...reste,
    parMachine: remplace ?? parMachine,
  };
}

function panne(partiel: Partial<EvenementLecture> & Pick<EvenementLecture, "id_equipement" | "id_mode_defaillance">): EvenementLecture {
  return {
    tour: 2,
    description: "Panne",
    type_maintenance: "corrective_immediate",
    hors_temps_ouverture: false,
    duree_detection_h: 0.25,
    duree_attente_logistique_h: 0,
    duree_remise_en_service_h: 0.25,
    cout_pieces_eur: 100,
    cout_main_oeuvre_eur: 40,
    cout_sous_traitance_eur: 0,
    cout_arret_production_eur: 1800,
    cout_total_eur: 1940,
    ...partiel,
  };
}

function ctx(partiel: Partial<ContexteLecture> = {}): ContexteLecture {
  return {
    photo: partiel.photo ?? photo(),
    evenements: partiel.evenements ?? [],
    preuvesFaites: partiel.preuvesFaites ?? ["ai", "ao", "aligne", "trs", "cout"],
    badges: partiel.badges ?? ["F4", "F5", "F6", "F7", "F8"],
    tour: partiel.tour ?? 2,
  };
}

function jusquAuBilan(p: PartieN2): PartieN2 {
  let garde = 0;
  while (p.phase !== "bilan" && p.phase !== "termine" && garde < 80) {
    p = appliquerNiveau2(p, politiqueReferenceN2(p));
    if (p.erreur) throw new Error(p.erreur);
    garde += 1;
  }
  return p;
}

function idQcm(questions: readonly QcmLecture[], id: string): QcmLecture | undefined {
  return questions.find((question) => question.id === id);
}

describe("preuve unique", () => {
  it("ne demande la saisie qu'une fois, puis passe en GMAO auto", () => {
    let p = jusquAuBilan(demarrerNiveau2("2026", "Nora L."));
    p = appliquerNiveau2(p, { type: "formation", id: "F5", issue: "badge" });
    const ao = p.bilan?.champs.filter((champ) => champ.id.startsWith("ao-")) ?? [];
    expect(ao.length).toBe(ORDRE_LIGNE.length);
    expect(ao.every((champ) => !champ.rempliParLeJeu && !champ.gmaoAuto && !champ.resolu)).toBe(true);
    expect(p.bilan?.qcm ?? []).toEqual([]);

    p = appliquerNiveau2(p, politiqueReferenceN2(p));
    expect(p.bilan?.champs.filter((champ) => champ.id.startsWith("ao-")).every((champ) => champ.resolu && champ.essais === 0)).toBe(true);
    p = appliquerNiveau2(p, { type: "tour-suivant" });
    expect(p.preuves.faites).toEqual(["ao"]);

    p = jusquAuBilan(p);
    const suite = p.bilan?.champs.filter((champ) => champ.id.startsWith("ao-")) ?? [];
    expect(suite.every((champ) => champ.gmaoAuto && champ.resolu && champ.dernierMessage === MENTION_PREUVE_GMAO)).toBe(true);
    expect(champsPourJustesse(suite)).toEqual([]);
    expect(p.bilan?.qcm.map((question) => question.id)).toEqual(
      genererQcmLecture({
        photo: p.bilan!.photo,
        evenements: p.evenements,
        preuvesFaites: p.preuves.faites,
        badges: p.formations.badges,
        tour: p.tour,
      }).map((question) => question.id),
    );
    expect(p.bilan?.qcm.every((question) => question.famille === "ao")).toBe(true);
  });

  it("reporte la preuve d'Ai tant que N = 0, puis la demande au premier bilan calculable", () => {
    const vide = photo();
    expect(aiCalculable(vide)).toBe(false);
    expect(preuvesApresCloture([], ["F4"], vide, 4)).toEqual([]);
    expect(appliquerBadgesAuxChamps(champsDepuis(vide), ["F4"]).some((champ) => champ.id.startsWith("ai-"))).toBe(false);

    const avec = photo();
    avec.parMachine.REM = machine({ N: 1, Ai: 98, Ao: 94, sommeTA: 2, MTBF: 78, MTTR: 1.5, MDT: 2 });
    expect(aiCalculable(avec)).toBe(true);
    const preuve = appliquerBadgesAuxChamps(champsDepuis(avec), ["F4"]);
    expect(preuve.find((champ) => champ.id === "ai-REM")).toMatchObject({ rempliParLeJeu: false, gmaoAuto: false, resolu: false });
    expect(preuve.filter((champ) => champ.id.startsWith("ao-")).every((champ) => champ.rempliParLeJeu)).toBe(true);

    const faites = preuvesApresCloture([], ["F4"], avec, 5);
    expect(faites).toEqual(["ai"]);
    const gmao = appliquerBadgesAuxChamps(champsDepuis(avec), ["F4"], faites);
    expect(gmao.find((champ) => champ.id === "ai-REM")?.gmaoAuto).toBe(true);
    expect(gmao.find((champ) => champ.id === "ai-REM")?.dernierMessage).toBe(MENTION_PREUVE_GMAO);
  });

  it("compte la semaine 8 comme preuve, que le badge y soit acquis ou que la preuve ait été reportée", () => {
    const vide = photo();
    expect(preuvesApresCloture([], ["F4"], vide, 8)).toEqual(["ai"]);
    const cout = appliquerBadgesAuxChamps(champsDepuis(vide), ["F8"]);
    expect(cout.find((champ) => champ.id === "cout-arret")).toMatchObject({ rempliParLeJeu: false, gmaoAuto: false, resolu: false });
    expect(genererQcmLecture(ctx({ photo: vide, preuvesFaites: [], badges: ["F8"], tour: 8 }))).toEqual([]);

    const fin = jouerNiveau2("2026", (p) => {
      if (p.phase === "bilan" && p.tour >= 8 && !p.formations.badges.includes("F8")) {
        return { type: "formation", id: "F8", issue: "badge" };
      }
      return politiqueReferenceN2(p);
    });
    const dernier = fin.bilansClos.at(-1);
    expect(dernier?.tour).toBe(8);
    expect(dernier?.champs.find((champ) => champ.id === "cout-arret")).toMatchObject({ gmaoAuto: false, rempliParLeJeu: false, resolu: true });
    expect(dernier?.qcm.find((question) => question.famille === "cout")).toBeUndefined();
    expect(fin.preuves.faites).toContain("cout");
  });
});

describe("QCM de lecture", () => {
  it("propose l'Ao seulement s'il y a un ΣTA strictement maximal, et le saute si ex æquo ou ΣTA = 0", () => {
    const nul = genererQcmLecture(ctx({ preuvesFaites: ["ao"], badges: ["F5"] }));
    expect(idQcm(nul, "ao")).toBeUndefined();

    const unique = photo();
    unique.parMachine.REM = machine({ sommeTA: 4, Ao: 95 });
    unique.parMachine.ETI = machine({ sommeTA: 1, Ao: 98 });
    const question = idQcm(genererQcmLecture(ctx({ photo: unique, preuvesFaites: ["ao"], badges: ["F5"] })), "ao");
    expect(question?.reponse).toBe("REM");
    expect(question?.choix).toHaveLength(ORDRE_LIGNE.length);

    const egal = photo();
    egal.parMachine.REM = machine({ sommeTA: 4 });
    egal.parMachine.ETI = machine({ sommeTA: 4 });
    expect(idQcm(genererQcmLecture(ctx({ photo: egal, preuvesFaites: ["ao"], badges: ["F5"] })), "ao")).toBeUndefined();
  });

  it("pose l'écart Ai − Ao seulement à partir de 0,5 point, et désigne le temps hors réparation active", () => {
    const faible = photo();
    faible.parMachine.REM = machine({ N: 1, Ai: 90.4, Ao: 90, sommeTA: 2 });
    expect(idQcm(genererQcmLecture(ctx({ photo: faible, preuvesFaites: ["ai"], badges: ["F4"] })), "ecart-ai-ao")).toBeUndefined();

    const net = photo();
    net.parMachine.REM = machine({ N: 2, Ai: 96, Ao: 90, sommeTA: 4 });
    const question = idQcm(
      genererQcmLecture(
        ctx({
          photo: net,
          preuvesFaites: ["ai"],
          badges: ["F4"],
          evenements: [
            panne({
              id_equipement: "REM",
              id_mode_defaillance: "REM-M2",
              duree_detection_h: 0.25,
              duree_attente_logistique_h: 4,
              duree_remise_en_service_h: 0.25,
            }),
          ],
        }),
      ),
      "ecart-ai-ao",
    );
    expect(question?.reponse).toBe("hors-reparation");
    expect(question?.enonce).toMatch(/Remplisseuse|REM/);
    expect(question?.choix[0]?.texte).toMatch(/hors réparation active/);
    expect(question?.choix[0]?.texte).toMatch(/attente de pièce/);
    expect(question?.famille).toBe("ai");

    const pile = photo();
    pile.parMachine.SOU = machine({ N: 1, Ai: 90 + SEUIL_LECTURE_PT, Ao: 90, sommeTA: 1 });
    expect(idQcm(genererQcmLecture(ctx({ photo: pile, preuvesFaites: ["ai"], badges: ["F4"] })), "ecart-ai-ao")).toBeDefined();
  });

  it("pose le TRS seulement si un taux est strictement le plus bas d'au moins 0,5 point", () => {
    const serre = photo({ do: 80, tp: 80.4, tq: 99 });
    expect(idQcm(genererQcmLecture(ctx({ photo: serre, preuvesFaites: ["trs"], badges: ["F7"] })), "trs")).toBeUndefined();
    const egal = photo({ do: 80, tp: 80, tq: 99 });
    expect(idQcm(genererQcmLecture(ctx({ photo: egal, preuvesFaites: ["trs"], badges: ["F7"] })), "trs")).toBeUndefined();

    const net = photo({ do: 70, tp: 95, tq: 99 });
    const question = idQcm(genererQcmLecture(ctx({ photo: net, preuvesFaites: ["trs"], badges: ["F7"] })), "trs");
    expect(question?.reponse).toBe("do");
    expect(question?.choix.map((choix) => choix.id)).toEqual(["do", "tp", "tq"]);
  });

  it("pose le coût sur la panne la plus chère et son poste dominant, et le saute si ex æquo", () => {
    const chere = panne({ id_equipement: "ETI", id_mode_defaillance: "ETI-M1", description: "Cellule", cout_total_eur: 5000, cout_arret_production_eur: 4000, cout_pieces_eur: 200, cout_main_oeuvre_eur: 80 });
    const autre = panne({ id_equipement: "REM", id_mode_defaillance: "REM-M2", description: "Dose", cout_total_eur: 800, cout_arret_production_eur: 200, cout_pieces_eur: 500, cout_main_oeuvre_eur: 40 });
    const question = idQcm(genererQcmLecture(ctx({ evenements: [chere, autre], preuvesFaites: ["cout"], badges: ["F8"], tour: 2 })), "cout");
    expect(question?.reponse).toMatch(/ETI-M1.*perte$/);
    expect(question?.choix.some((choix) => choix.texte.includes("ETI-M1") && choix.texte.includes("perte de production"))).toBe(true);
    expect(question?.choix.some((choix) => choix.texte.includes("REM-M2"))).toBe(true);

    const memesTotaux = [
      panne({ id_equipement: "ETI", id_mode_defaillance: "ETI-M1", cout_total_eur: 2000 }),
      panne({ id_equipement: "REM", id_mode_defaillance: "REM-M2", cout_total_eur: 2000 }),
    ];
    expect(idQcm(genererQcmLecture(ctx({ evenements: memesTotaux, preuvesFaites: ["cout"], badges: ["F8"] })), "cout")).toBeUndefined();

    const postesEgaux = panne({
      id_equipement: "SOU",
      id_mode_defaillance: "SOU-M1",
      cout_main_oeuvre_eur: 500,
      cout_pieces_eur: 500,
      cout_arret_production_eur: 100,
      cout_total_eur: 1100,
    });
    expect(idQcm(genererQcmLecture(ctx({ evenements: [postesEgaux], preuvesFaites: ["cout"], badges: ["F8"] })), "cout")).toBeUndefined();

    const preventive = panne({
      id_equipement: "REM",
      id_mode_defaillance: "REM-M1",
      type_maintenance: "preventive_systematique",
      cout_total_eur: 9000,
      cout_pieces_eur: 8000,
    });
    const seule = idQcm(
      genererQcmLecture(ctx({ evenements: [preventive, autre], preuvesFaites: ["cout"], badges: ["F8"], tour: 2 })),
      "cout",
    );
    expect(seule?.reponse).toMatch(/REM-M2/);
    expect(seule?.choix.every((choix) => !choix.texte.includes("REM-M1"))).toBe(true);
  });

  it("ajoute A_ligne seulement sans ex æquo et seulement s'il reste une place dans les 4 questions", () => {
    const proche = photo({ aLigne: 90, produitAo: 90.4 });
    expect(idQcm(genererQcmLecture(ctx({ photo: proche, preuvesFaites: ["aligne"], badges: ["F6"] })), "aligne")).toBeUndefined();

    const bas = photo({ aLigne: 80, produitAo: 86, do: 70, tp: 95, tq: 99 });
    bas.parMachine.REM = machine({ N: 1, sommeTA: 5, Ao: 90, Ai: 96 });
    const complet = genererQcmLecture(
      ctx({
        photo: bas,
        evenements: [panne({ id_equipement: "ETI", id_mode_defaillance: "ETI-M1", cout_total_eur: 3000, cout_arret_production_eur: 2500 })],
      }),
    );
    expect(complet.map((question) => question.id)).toEqual(["ao", "ecart-ai-ao", "trs", "cout"]);

    const sansCout = genererQcmLecture(ctx({ photo: bas, evenements: [] }));
    expect(sansCout.map((question) => question.id)).toEqual(["ao", "ecart-ai-ao", "trs", "aligne"]);
    expect(idQcm(sansCout, "aligne")?.reponse).toBe("aligne");

    const produitPlusBas = photo({ aLigne: 96, produitAo: 80 });
    expect(idQcm(genererQcmLecture(ctx({ photo: produitPlusBas, preuvesFaites: ["aligne"], badges: ["F6"] })), "aligne")?.reponse).toBe("produit");
  });

  it("n'affiche un QCM que si la preuve de l'indicateur est déjà faite", () => {
    const lisible = photo({ do: 70, tp: 95, tq: 99 });
    lisible.parMachine.REM = machine({ N: 1, sommeTA: 4, Ao: 90, Ai: 96 });
    expect(genererQcmLecture(ctx({ photo: lisible, preuvesFaites: [], badges: ["F4", "F5", "F7"] }))).toEqual([]);
    expect(genererQcmLecture(ctx({ photo: lisible, preuvesFaites: ["ao"], badges: [] }))).toEqual([]);
    expect(idQcm(genererQcmLecture(ctx({ photo: lisible, preuvesFaites: ["trs"], badges: ["F7"] })), "trs")?.reponse).toBe("do");
  });
});

describe("18 points de calculs", () => {
  it("laisse les tolérances inchangées", () => {
    expect(toleranceChamp("aligne")).toBe(0.1);
    expect(toleranceChamp("ai-REM")).toBe(0.1);
    expect(toleranceChamp("ao-REM")).toBe(0.05);
    expect(toleranceChamp("do")).toBe(0.05);
    expect(toleranceChamp("tp")).toBe(0.05);
    expect(toleranceChamp("tq")).toBe(0.05);
    expect(toleranceChamp("trs")).toBe(0.05);
    expect(toleranceChamp("cout-arret")).toBe(1);
    expect(SEUIL_LECTURE_PT).toBe(0.5);
  });

  it("mêle preuves et QCM dans les 18 points, sans ajouter de poids et sans renoter la GMAO", () => {
    expect(FORMULE_POINTS_CALCULS).toMatch(/18 ×/);
    expect(FORMULE_POINTS_CALCULS).toMatch(/0,5/);
    expect(FORMULE_POINTS_CALCULS).toMatch(/GMAO auto hors moyenne/);
    expect(FORMULE_POINTS_CALCULS).toMatch(/bons ×5/);
    expect(FORMULE_POINTS_CALCULS).toMatch(/dépassements ×2/);

    const preuve = champ("ao-REM", { resolu: true, essais: 0, valeurSaisie: 90 });
    const preuveMoitie = champ("trs", { resolu: true, essais: 1, valeurSaisie: 70 });
    const gmao = champ("ao-ETI", { gmaoAuto: true, resolu: true, valeurSaisie: 90, dernierMessage: MENTION_PREUVE_GMAO });
    const auto = champ("aligne", { rempliParLeJeu: true, resolu: true, valeurSaisie: 80 });
    const juste = qcm("ao", "ao", { essais: 0, resolu: true });
    const faux = qcm("trs", "trs", { essais: 2, resolu: true, correctionAffichee: true });
    const moitie = qcm("ecart-ai-ao", "ai", { essais: 1, resolu: true });
    expect(creditQcm(juste)).toBe(1);
    expect(creditQcm(moitie)).toBe(0.5);
    expect(creditQcm(faux)).toBe(0);

    const notes = creditsIndicateurs([
      bilan(5, [preuve, gmao], []),
      bilan(6, [gmao, preuveMoitie], [juste, faux]),
      bilan(8, [gmao, auto], [moitie]),
    ]);
    expect(notes.map((note) => note.credit)).toEqual([1, 0.5, 1, 0, 0, 0.5]);
    expect(ratioCalculs(notes)).toBe(0.5);
    const score = calculerScoreNiveau2({
      aoGoulotPct: 92,
      trsPct: 65,
      coutGlobal: 1000,
      coutReference: 1000,
      calculs: notes,
      bons: [{ credit: 1 }, { credit: 1 }],
      depassements: [{ credit: 1 }],
      goulotPremierCoup: true,
    });
    expect(score.pointsCalculs).toBeCloseTo(9);
    expect(score.pointsBon).toBeCloseTo(5);
    expect(score.pointsDepassement).toBeCloseTo(2);
    expect(score.pointsJustesse).toBeCloseTo(16);
    expect(creditsIndicateurs([bilan(3, [gmao, auto], [])])).toEqual([]);
    expect(ratioCalculs([])).toBe(0);
  });
});

describe("sauvegarde et niveau 1", () => {
  it("mémorise les preuves et l'état des QCM, les rejoue, et les remet à zéro pour une nouvelle partie", () => {
    let p = jusquAuBilan(demarrerNiveau2("preuve", "Nora L."));
    p = appliquerNiveau2(p, { type: "formation", id: "F5", issue: "badge" });
    p = appliquerNiveau2(p, politiqueReferenceN2(p));
    p = appliquerNiveau2(p, { type: "tour-suivant" });
    p = jusquAuBilan(p);
    expect(p.preuves.faites).toContain("ao");

    const rejouee = rejouerNiveau2(p.seedLabel, p.pseudo, p.journal);
    expect(rejouee.preuves.faites).toEqual(p.preuves.faites);
    expect(rejouee.bilan?.qcm.map((question) => question.id)).toEqual(p.bilan?.qcm.map((question) => question.id));
    expect(rejouee.bilan?.champs.filter((champ) => champ.id.startsWith("ao-")).every((champ) => champ.gmaoAuto)).toBe(true);

    if (p.bilan && p.bilan.qcm.length === 0) {
      p.bilan.qcm.push(qcm("ao", "ao", {}));
    }
    const id = p.bilan?.qcm[0]?.id ?? "";
    p = appliquerNiveau2(p, { type: "saisie", valeurs: {}, qcm: { [id]: "mauvaise-reponse" } });
    expect(p.bilan?.qcm[0]?.essais).toBe(1);
    expect(p.bilan?.qcm[0]?.resolu).toBe(false);
    const relu = restaurerPartieN2(JSON.parse(JSON.stringify(p)) as PartieN2);
    expect(relu.preuves.faites).toEqual(p.preuves.faites);
    expect(relu.bilan?.qcm.map((question) => ({ id: question.id, essais: question.essais, resolu: question.resolu }))).toEqual(
      p.bilan?.qcm.map((question) => ({ id: question.id, essais: question.essais, resolu: question.resolu })),
    );

    const sansPreuve = JSON.parse(JSON.stringify(p)) as PartieN2;
    delete (sansPreuve as { preuves?: unknown }).preuves;
    expect(restaurerPartieN2(sansPreuve).preuves.faites).toEqual([]);

    const neuve = demarrerNiveau2(p.seedLabel, p.pseudo);
    expect(neuve.preuves.faites).toEqual([]);
    expect(neuve.bilansClos).toEqual([]);
    expect(neuve.journal).toEqual([]);
    expect(neuve.formations.badges).toEqual([]);
  });

  it("laisse le niveau 1 figé", () => {
    const niveau1 = jouer("2026", politiqueReference);
    expect(niveau1.evenements.every((ev) => ev.id_equipement === "REM")).toBe(true);
    expect(niveau1.rng).toBe(440014105);
    expect(niveau1.phase).toBe("termine");
  });
});

function champsDepuis(source: PhotoLigne): ChampCalcul[] {
  return appliquerBadgesAuxChamps(
    ORDRE_LIGNE.flatMap((id) => {
      const ind = source.parMachine[id];
      if (!ind) return [];
      const champs: ChampCalcul[] = [];
      if (ind.N > 0 && ind.Ai !== null) champs.push(nouveauChampCalcul(`ai-${id}`, `Ai ${id}`, ind.Ai));
      champs.push(nouveauChampCalcul(`ao-${id}`, `Ao ${id}`, ind.Ao));
      return champs;
    }).concat([
      nouveauChampCalcul("aligne", "A_ligne", source.aLigne),
      nouveauChampCalcul("do", "Do", source.do),
      nouveauChampCalcul("tp", "Tp", source.tp),
      nouveauChampCalcul("tq", "Tq", source.tq),
      nouveauChampCalcul("trs", "TRS", source.trs),
      nouveauChampCalcul("cout-arret", "Coût d'arrêt", source.coutArret),
    ]),
    [],
  );
}

function champ(id: string, partiel: Partial<ChampCalcul>): ChampCalcul {
  return { ...nouveauChampCalcul(id, id, 10), ...partiel };
}

function qcm(id: string, famille: QcmLecture["famille"], partiel: Partial<QcmLecture>): QcmLecture {
  return {
    id,
    famille,
    enonce: id,
    choix: [{ id: "ok", texte: "ok" }],
    reponse: "ok",
    essais: 0,
    resolu: false,
    correctionAffichee: false,
    reponseSaisie: null,
    dernierMessage: null,
    ...partiel,
  };
}

function bilan(tour: number, champs: ChampCalcul[], qcmListe: QcmLecture[]): PartieN2["bilansClos"][number] {
  return { tour, tr: tour * 80, photo: photoExerciceLigne(), champs, qcm: qcmListe };
}
