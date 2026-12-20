import { describe, expect, it } from "vitest";
import {
  CASSE_REM_M3_EUR,
  CASSE_REM_M3_H,
  COUT_MO_SAMEDI_REM_M3,
  INTERVENTION_REM_M3_H_HOMME,
  RONDE_VIB_H,
  SEUIL_ALERTE_MM_S,
  SEUIL_CRITIQUE_MM_S,
  VIB_PENTE_MAX,
  VIB_PENTE_MIN,
  VIB_V0_MAX,
  VIB_V0_MIN,
  cassePossible,
  coutInterventionProgrammeeRemM3,
  enregistrerRonde,
  etatVibratoireInitial,
  niveauVibratoire,
  oublierRonde,
  penteTendance,
  semainesAvantSeuil,
  tirerCasseCatastrophique,
  tirerModeleVibratoire,
  vitesseSemaine,
} from "../src/sim/vibratoire-n3";
import { prixOutilVibratoire } from "../src/sim/niveau3-regles";
import { usine } from "../src/sim/usine";

describe("niveau 3, surveillance vibratoire REM-M3", () => {
  it("tire v0 et la pente dans les bornes de la graine, seuils 4,5 et 7,1", () => {
    expect(prixOutilVibratoire()).toBe(2_500);
    expect(RONDE_VIB_H).toBe(0.5);
    expect(SEUIL_ALERTE_MM_S).toBe(4.5);
    expect(SEUIL_CRITIQUE_MM_S).toBe(7.1);
    for (const graine of ["2026", "1", "42", "n3"]) {
      const modele = tirerModeleVibratoire(graine);
      expect(modele.v0).toBeGreaterThanOrEqual(VIB_V0_MIN);
      expect(modele.v0).toBeLessThanOrEqual(VIB_V0_MAX);
      expect(modele.pente).toBeGreaterThanOrEqual(VIB_PENTE_MIN);
      expect(modele.pente).toBeLessThanOrEqual(VIB_PENTE_MAX);
      expect(tirerModeleVibratoire(graine)).toEqual(modele);
    }
    expect(vitesseSemaine({ v0: 3.0, pente: 0.5 }, 1)).toBe(3.0);
    expect(vitesseSemaine({ v0: 3.0, pente: 0.5 }, 3)).toBe(4.0);
    expect(niveauVibratoire(4.4)).toBe("normal");
    expect(niveauVibratoire(4.5)).toBe("alerte");
    expect(niveauVibratoire(7.1)).toBe("critique");
  });

  it("marque un point manquant si la ronde est oubliée et n'autorise pas de casse sous 7,1", () => {
    let etat = etatVibratoireInitial("2026");
    etat = enregistrerRonde(etat, 1);
    etat = oublierRonde(etat, 2);
    etat = enregistrerRonde(etat, 3);
    expect(etat.courbe.find((p) => p.semaine === 2)?.oubliee).toBe(true);
    expect(etat.courbe.find((p) => p.semaine === 2)?.valeur).toBeNull();
    expect(etat.courbe.find((p) => p.semaine === 1)?.valeur).not.toBeNull();
    expect(cassePossible(7.09)).toBe(false);
    expect(tirerCasseCatastrophique(1, 7.0).casse).toBe(false);
    expect(cassePossible(7.1)).toBe(true);
    expect(CASSE_REM_M3_H).toBe(54);
    expect(CASSE_REM_M3_EUR).toBe(64_800);
  });

  it("chiffre le samedi 22 h·homme à 1 100 € hors enveloppe, et E02 en samedi+dimanche ou sous-traitance", () => {
    expect(INTERVENTION_REM_M3_H_HOMME).toBe(22);
    expect(usine.couts.taux_main_oeuvre_heures_sup_eur_par_h).toBe(50);
    expect(COUT_MO_SAMEDI_REM_M3).toBe(1_100);
    const samedi = coutInterventionProgrammeeRemM3(false);
    expect(samedi.heuresHomme).toBe(22);
    expect(samedi.heuresCalendaire).toBeCloseTo(22 / 3, 2);
    expect(samedi.coutMoEur).toBe(1_100);
    expect(samedi.arretProductionH).toBe(0);
    expect(samedi.horsEnveloppe).toBe(true);

    const dimanche = coutInterventionProgrammeeRemM3(true, "samedi_dimanche");
    expect(dimanche.option).toBe("samedi_dimanche");
    expect(dimanche.heuresSamedi).toBe(16);
    expect(dimanche.heuresDimanche).toBe(6);
    expect(dimanche.coutMoEur).toBe(16 * 50 + 6 * 80);
    expect(usine.couts.taux_main_oeuvre_dimanche_eur_par_h).toBe(80);

    const st = coutInterventionProgrammeeRemM3(true, "sous_traitance");
    expect(st.option).toBe("sous_traitance");
    expect(st.coutMoEur).toBe(22 * 90 + 150);
  });

  it("retrouve la pente et les semaines avant seuil de F11", () => {
    expect(penteTendance(3.0, 4.0, 2)).toBe(0.5);
    expect(semainesAvantSeuil(4.0, 0.5, 4.5)).toBe(1);
    expect(semainesAvantSeuil(4.0, 0.5, 7.1)).toBeCloseTo(6.2, 10);
  });
});
