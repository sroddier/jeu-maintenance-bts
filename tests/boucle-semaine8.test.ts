import { describe, expect, it } from "vitest";
import { libelleHoraire } from "../src/sim/format";
import { NIVEAU_1 } from "../src/sim/niveau1";
import { NIVEAU_2 } from "../src/sim/niveau2-regles";
import { jouer, politiqueReference, type EvenementPartie } from "../src/sim/partie";
import { jouerNiveau2, politiqueReferenceN2, type EvenementN2 } from "../src/sim/partie-niveau2";
import { heuresParSemaine } from "../src/sim/usine";

const HORIZON = NIVEAU_2.nbTours * heuresParSemaine();

/** Instants d'ouverture comptés deux fois : une boucle rejoue le même arrêt. */
function instantsDoubles(evenements: readonly (EvenementN2 | EvenementPartie)[]): string[] {
  const vus = new Set<string>();
  const doubles: string[] = [];
  for (const ev of evenements) {
    if (ev.debut_arret_h_ouverture === null) continue;
    const cle = `${ev.tour}|${ev.id_mode_defaillance}|${ev.debut_arret_h_ouverture.toFixed(6)}`;
    if (vus.has(cle)) doubles.push(cle);
    else vus.add(cle);
  }
  return doubles;
}

describe("fin de campagne du niveau 2", () => {
  it("termine la semaine 8 de la graine g45 sans relancer REM-M1 le vendredi à 21 h", () => {
    const partie = jouerNiveau2("g45", politiqueReferenceN2);
    expect(partie.phase).toBe("termine");
    expect(partie.tour).toBe(NIVEAU_2.nbTours);
    expect(partie.heure).toBe(HORIZON);
    expect(partie.panne).toBeNull();

    const joints = partie.evenements.filter(
      (ev) => ev.id_mode_defaillance === "REM-M1" && ev.type_maintenance === "corrective_immediate",
    );
    const vendredi21h = joints.filter(
      (ev) => ev.debut_arret_h_ouverture !== null && libelleHoraire(ev.debut_arret_h_ouverture, heuresParSemaine()) === "vendredi 21 h 00",
    );
    expect(vendredi21h).toEqual([]);

    const fantomes = partie.evenements.filter((ev) => ev.type_maintenance === "corrective_immediate" && ev.duree_arret_totale_h === 0);
    expect(fantomes).toEqual([]);

    // La surcharge d'âge 300–400 h décale le calendrier : la fuite de joint
    // qui se coupait à la dernière heure n'est plus forcément là. S'il en reste
    // une dans les deux dernières heures, elle est tronquée une seule fois.
    const coupes = joints.filter(
      (ev) => ev.tour === NIVEAU_2.nbTours && ev.debut_arret_h_ouverture !== null && HORIZON - ev.debut_arret_h_ouverture < 2,
    );
    for (const coupe of coupes) {
      expect(coupe.duree_arret_totale_h).toBeGreaterThan(0);
      expect(coupe.duree_arret_totale_h).toBeLessThan(HORIZON - (coupe.debut_arret_h_ouverture ?? 0));
    }
    expect(instantsDoubles(partie.evenements)).toEqual([]);

    const parHeure = new Map<string, number>();
    for (const ligne of partie.recit) {
      if (!ligne.texte.includes("Fuite de joint") || ligne.heure === null) continue;
      const cle = `${ligne.tour}|${ligne.heure}`;
      parHeure.set(cle, (parHeure.get(cle) ?? 0) + 1);
    }
    for (const nombre of parHeure.values()) expect(nombre).toBe(1);
  });

  it("aucune graine du balayage ne boucle ni ne bloque, semaine 8 comprise", () => {
    const graines: string[] = [];
    for (let i = 0; i < 200; i++) graines.push(`g${i}`);
    for (let i = 0; i < 100; i++) graines.push(String(i));
    graines.push("2026");

    for (const graine of graines) {
      const partie = jouerNiveau2(graine, politiqueReferenceN2, 2000);
      expect(partie.phase, graine).toBe("termine");
      expect(partie.tour, graine).toBe(NIVEAU_2.nbTours);
      expect(partie.heure, graine).toBe(HORIZON);
      expect(partie.panne, graine).toBeNull();
      expect(instantsDoubles(partie.evenements), graine).toEqual([]);
      const fantomes = partie.evenements.filter((ev) => ev.type_maintenance === "corrective_immediate" && ev.duree_arret_totale_h === 0);
      expect(fantomes, `${graine} arrêt de durée nulle`).toEqual([]);
    }
  }, 60_000);
});

describe("fin de campagne du niveau 1", () => {
  it("ne rejoue pas non plus la panne tronquée du vendredi à 21 h", () => {
    const graines: string[] = ["2026"];
    for (let i = 0; i < 80; i++) graines.push(String(i), `g${i}`);
    const horizon = NIVEAU_1.nbTours * heuresParSemaine();
    for (const graine of graines) {
      const partie = jouer(graine, politiqueReference, 2000);
      expect(partie.phase, graine).toBe("termine");
      expect(partie.tour, graine).toBe(NIVEAU_1.nbTours);
      expect(partie.heure, graine).toBe(horizon);
      expect(partie.panne, graine).toBeNull();
      expect(instantsDoubles(partie.evenements), graine).toEqual([]);
      const fantomes = partie.evenements.filter((ev) => ev.type_maintenance === "corrective_immediate" && ev.duree_arret_totale_h === 0);
      expect(fantomes, `${graine} arrêt de durée nulle`).toEqual([]);
    }
  });
});
