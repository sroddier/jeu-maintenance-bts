import { tirageVieConditionnelle } from "./fiabilite";
import { graineDepuisTexte, suivant } from "./prng";
import type { ModeDefaillance } from "./types";
import { usine } from "./usine";

/**
 * Surcharge du niveau 2 seulement. `usine.json` ne porte pas ces âges :
 * les organes d'usure mécanique (β > 1) démarrent entre 300 et 400 h
 * pour que BOU-M1, SOU-M2, FAR-M2 et ETI-M2 sortent pendant les 8 semaines.
 * REM-M3 (η = 4 000 h) reste rare.
 *
 * REM-M1 n'est pas dans la surcharge. Les joints ont déjà le préventif
 * systématique du samedi et un η court : les vieillir de 300 h les ferait
 * tomber en boucle et décalerait la fin de campagne. Ils restent à l'âge 0.
 */
export const AGE_USURE_MIN_H = 300;
export const AGE_USURE_MAX_H = 400;
export const MODE_USURE_EXCLU = "REM-M1";

export function estOrganeUsureMeca(mode: ModeDefaillance): boolean {
  return mode.specialite === "mecanique" && mode.beta > 1 && mode.id_mode !== MODE_USURE_EXCLU;
}

/** Remise à neuf seulement pour une usure mécanique. Une loi β ≤ 1 ne se « remplace » pas. */
export function remplacementSystematiqueAutorise(mode: ModeDefaillance): boolean {
  return mode.specialite === "mecanique" && mode.beta > 1;
}

export function organesUsureMeca(): ModeDefaillance[] {
  const liste: ModeDefaillance[] = [];
  for (const eq of usine.equipements) {
    for (const mode of eq.modes) {
      if (estOrganeUsureMeca(mode)) liste.push(mode);
    }
  }
  return liste;
}

export interface AgeUsure {
  age: number;
  prochain: number;
}

/** Âges initiaux tirés sur un flux à part : le générateur des pannes ne bouge pas. */
export function agesUsureInitiaux(seedLabel: string): Record<string, AgeUsure> {
  let state = graineDepuisTexte(`${seedLabel.trim()}:n2-age-usure`);
  const out: Record<string, AgeUsure> = {};
  for (const mode of organesUsureMeca()) {
    const tirage = suivant(state);
    state = tirage.state;
    const age = round4(AGE_USURE_MIN_H + tirage.value * (AGE_USURE_MAX_H - AGE_USURE_MIN_H));
    const vie = tirageVieConditionnelle(state, mode, age);
    state = vie.state;
    out[mode.id_mode] = { age, prochain: round4(vie.age) };
  }
  return out;
}

export function ageApresReduction(age: number, gammaH: number, heures: number): number {
  return round4(Math.max(gammaH, age - heures));
}

function round4(n: number): number {
  return Math.round(n * 10000) / 10000;
}
