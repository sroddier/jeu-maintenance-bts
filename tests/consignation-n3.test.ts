import { describe, expect, it } from "vitest";
import {
  CONSIGNATIONS_BADGE,
  GUIDAGES_CONSIGNATION,
  MALUS_ORDRE,
  MALUS_OUBLI_OU_TYPE,
  ORDRE_ETAPES,
  PLAFOND_MALUS_SECURITE,
  choisirTypeConsignation,
  etatConsignationInitial,
  etapesPourType,
  interventionAutorisee,
  modesConsignation,
  ouvrirConsignation,
  poserEtapeConsignation,
  tenterInterventionSansConsignation,
  type IdEtapeConsignation,
} from "../src/sim/consignation-n3";
import { modeQuelconque, usine } from "../src/sim/usine";

const ELECTRIQUES = ["SOU-M1", "BOU-M2", "ETI-M1", "ETI-M2", "FAR-M1", "CON-M1"];
const LES_DEUX = ["SOU-M2", "REM-M1", "REM-M2", "REM-M3", "BOU-M1", "FAR-M2", "CON-M2"];

function consignerJuste(modeId: string, etat = etatConsignationInitial(), tour = 4) {
  const mode = modeQuelconque(modeId);
  let courant = ouvrirConsignation(etat, mode);
  const type = mode.consignation === "electrique" ? "electrique" : "les_deux";
  courant = choisirTypeConsignation(courant, type, tour).etat;
  for (const etape of ORDRE_ETAPES) {
    courant = poserEtapeConsignation(courant, etape, tour).etat;
  }
  return courant;
}

describe("niveau 3, consignation bloquante", () => {
  it("lit les 13 modes : 6 électriques et 7 « les deux »", () => {
    const modes = modesConsignation();
    expect(modes).toHaveLength(13);
    expect(modes.filter((m) => m.type === "electrique").map((m) => m.id)).toEqual(ELECTRIQUES);
    expect(modes.filter((m) => m.type === "les_deux").map((m) => m.id)).toEqual(LES_DEUX);
    expect(usine.equipements.flatMap((eq) => eq.modes).every((mode) => mode.consignation)).toBe(true);
  });

  it("impose les 4 étapes dans l'ordre exact pour chaque type", () => {
    expect(etapesPourType("electrique").map((e) => e.titre)).toEqual([
      "Séparation",
      "Condamnation et signalisation",
      "Identification",
      "VAT",
    ]);
    expect(etapesPourType("mecanique").map((e) => e.titre)).toEqual([
      "Séparation / coupure",
      "Condamnation",
      "Dissipation / purge",
      "Vérification",
    ]);
    expect(etapesPourType("les_deux").map((e) => e.titre)).toEqual([
      "Séparation",
      "Condamnation",
      "Identification et dissipation / purge",
      "VAT et vérification",
    ]);
    expect(ORDRE_ETAPES).toEqual(["separation", "condamnation", "identification_dissipation", "vat_verification"]);
  });

  it("guide les 2 premières consignations avec Sofia, sans malus d'ordre", () => {
    expect(GUIDAGES_CONSIGNATION).toBe(2);
    let etat = etatConsignationInitial();
    etat = ouvrirConsignation(etat, modeQuelconque("SOU-M1"));
    expect(etat.session?.guidee).toBe(true);
    etat = choisirTypeConsignation(etat, "electrique", 1).etat;
    const mauvais = poserEtapeConsignation(etat, "vat_verification", 1);
    expect(mauvais.ok).toBe(false);
    expect(mauvais.malus).toBe(0);
    expect(mauvais.etat.malusCumule).toBe(0);
    expect(mauvais.message).toMatch(/Sofia/);
    etat = consignerJuste("SOU-M1");
    expect(etat.consignationsFaites).toBe(1);
    expect(etat.guidagesRestants).toBe(1);
    etat = consignerJuste("REM-M3", etat);
    expect(etat.guidagesRestants).toBe(0);
    etat = ouvrirConsignation(etat, modeQuelconque("BOU-M1"));
    expect(etat.session?.guidee).toBe(false);
  });

  it("bloque Intervenir tant que la consignation n'est pas validée, −5 oubli ou mauvais type", () => {
    let etat = ouvrirConsignation(etatConsignationInitial(), modeQuelconque("REM-M1"));
    expect(interventionAutorisee(etat)).toBe(false);
    const oubli = tenterInterventionSansConsignation(etat, 3);
    expect(oubli.bloque).toBe(true);
    expect(oubli.malus).toBe(MALUS_OUBLI_OU_TYPE);
    expect(oubli.etat.journal.some((l) => l.motif === "oubli")).toBe(true);

    etat = ouvrirConsignation(etatConsignationInitial(), modeQuelconque("REM-M3"));
    const mauvaisType = choisirTypeConsignation(etat, "electrique", 4);
    expect(mauvaisType.ok).toBe(false);
    expect(mauvaisType.bloque).toBe(true);
    expect(mauvaisType.malus).toBe(5);
    expect(interventionAutorisee(mauvaisType.etat)).toBe(false);
  });

  it("retire −2 par erreur d'ordre après le guidage, bloquant jusqu'au bon ordre, plafond −15", () => {
    let etat = etatConsignationInitial();
    etat = consignerJuste("SOU-M1", etat);
    etat = consignerJuste("ETI-M1", etat);
    etat = ouvrirConsignation(etat, modeQuelconque("FAR-M1"));
    etat = choisirTypeConsignation(etat, "electrique", 5).etat;
    const erreur = poserEtapeConsignation(etat, "condamnation", 5);
    expect(erreur.ok).toBe(false);
    expect(erreur.bloque).toBe(true);
    expect(erreur.malus).toBe(MALUS_ORDRE);
    expect(erreur.etat.session?.etapesFaites).toEqual([]);
    etat = erreur.etat;
    for (const etape of ORDRE_ETAPES) etat = poserEtapeConsignation(etat, etape, 5).etat;
    expect(interventionAutorisee(etat)).toBe(true);

    etat = etatConsignationInitial();
    for (let i = 0; i < 4; i += 1) {
      etat = tenterInterventionSansConsignation(etat, 6).etat;
    }
    expect(etat.malusCumule).toBe(PLAFOND_MALUS_SECURITE);
    etat = tenterInterventionSansConsignation(etat, 6).etat;
    expect(etat.malusCumule).toBe(15);
    expect(etat.jaugeSecurite).toBe(85);
  });

  it("attribue le badge Consignateur après 5 consignations justes sans oubli ni erreur", () => {
    let etat = etatConsignationInitial();
    const modes = ["SOU-M1", "BOU-M2", "ETI-M1", "ETI-M2", "FAR-M1"];
    for (const modeId of modes) etat = consignerJuste(modeId, etat);
    expect(etat.justesSansErreur).toBe(CONSIGNATIONS_BADGE);
    expect(etat.badgeConsignateur).toBe(true);

    let casse = consignerJuste("SOU-M1");
    casse = consignerJuste("BOU-M2", casse);
    casse = ouvrirConsignation(casse, modeQuelconque("ETI-M1"));
    casse = tenterInterventionSansConsignation(casse, 4).etat;
    casse = consignerJuste("ETI-M1", casse);
    expect(casse.badgeConsignateur).toBe(false);
    expect(casse.justesSansErreur).toBe(1);
  });

  it("valide chaque mode avec son type et l'ordre des 4 étapes", () => {
    for (const { id, type } of modesConsignation()) {
      let etat = ouvrirConsignation(etatConsignationInitial(), modeQuelconque(id));
      etat = choisirTypeConsignation(etat, type, 4).etat;
      for (const etape of ORDRE_ETAPES) {
        const resultat = poserEtapeConsignation(etat, etape as IdEtapeConsignation, 4);
        expect(resultat.ok).toBe(true);
        etat = resultat.etat;
      }
      expect(interventionAutorisee(etat)).toBe(true);
    }
  });
});
