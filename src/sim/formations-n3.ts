/**
 * Formations F9, F10 et F11 du niveau 3.
 * Contenus, exemples et exercices validés par l'Expert méthodes.
 */
import { parserNombre } from "./saisie";
import { calculerPointCommande, coutPossessionF10 } from "./stock-n3";
import { penteTendance, semainesAvantSeuil, SEUIL_ALERTE_MM_S, SEUIL_CRITIQUE_MM_S } from "./vibratoire-n3";
import { pieceParRef } from "./usine";

export const IDS_FORMATIONS_N3 = ["F9", "F10", "F11"] as const;
export type IdFormationN3 = (typeof IDS_FORMATIONS_N3)[number];

export interface SaisieFormationN3 {
  id: string;
  libelle: string;
  attendu: number;
  tolerance: number;
}

export interface FormationN3 {
  id: IdFormationN3;
  nom: string;
  tour: number;
  formule: string;
  exemple: { donnees: string; etapes: readonly string[] };
  exercice: { enonce: string; saisies: readonly SaisieFormationN3[] };
}

export const FORMATIONS_N3: readonly FormationN3[] = [
  {
    id: "F9",
    nom: "Point de commande",
    tour: 2,
    formule: "R = ⌈D/2⌉, PC = max(⌈c × (D + R)⌉, q_inter, 1), SS = PC − ⌈c × D⌉.",
    exemple: {
      donnees: "P-ETI-01 : c = 0,8 / semaine, D = 1 semaine, q_inter = 1.",
      etapes: ["R = ⌈1/2⌉ = 1", "PC = max(⌈0,8 × (1 + 1)⌉, 1, 1) = 2", "SS = 2 − ⌈0,8 × 1⌉ = 1"],
    },
    exercice: {
      enonce: "Pièce fictive : c = 0,25 / semaine, D = 4 semaines, q_inter = 1. Calcule le PC et le stock de sécurité.",
      saisies: [
        { id: "pc", libelle: "PC", attendu: 2, tolerance: 0 },
        { id: "ss", libelle: "SS", attendu: 1, tolerance: 0 },
      ],
    },
  },
  {
    id: "F10",
    nom: "Coût de possession",
    tour: 6,
    formule: "C_poss/sem = 0,004 × (Q/2 + SS) × Pu.",
    exemple: {
      donnees: "Pu = 200 €, Q = 4, SS = 1.",
      etapes: ["0,004 × (4/2 + 1) × 200 = 2,40 €/semaine"],
    },
    exercice: {
      enonce: "1 P-REM-04 en stock (5 750 €). Quel coût de possession par semaine, et sur 8 semaines ?",
      saisies: [
        { id: "hebdo", libelle: "Possession / semaine (€)", attendu: 23, tolerance: 0.5 },
        { id: "campagne", libelle: "Possession sur 8 semaines (€)", attendu: 184, tolerance: 0.5 },
      ],
    },
  },
  {
    id: "F11",
    nom: "Surveillance vibratoire",
    tour: 3,
    formule: "p = Δv / Δt, n_seuil = (v_seuil − v) / p.",
    exemple: {
      donnees: "2,5 → 3,3 mm/s en 2 semaines.",
      etapes: ["p = (3,3 − 2,5) / 2 = 0,4 mm/s/semaine", "alerte (4,5) dans (4,5 − 3,3) / 0,4 = 3 semaines"],
    },
    exercice: {
      enonce:
        "3,0 mm/s en S1 → 4,0 mm/s en S3. Pente, semaines avant l'alerte (4,5) et avant le critique (7,1). Décision : commander P-REM-04.",
      saisies: [
        { id: "pente", libelle: "Pente (mm/s/semaine)", attendu: 0.5, tolerance: 0.05 },
        { id: "alerte", libelle: "Semaines avant alerte", attendu: 1, tolerance: 0.1 },
        { id: "critique", libelle: "Semaines avant critique", attendu: 6.2, tolerance: 0.1 },
      ],
    },
  },
];

export function formationN3ParId(id: IdFormationN3): FormationN3 {
  const formation = FORMATIONS_N3.find((item) => item.id === id);
  if (!formation) throw new Error(`Formation ${id} inconnue`);
  return formation;
}

export function formationN3DuTour(tour: number): FormationN3 | null {
  return FORMATIONS_N3.find((item) => item.tour === tour) ?? null;
}

export function evaluerSaisieFormationN3(saisie: SaisieFormationN3, brut: string): { ok: boolean; valeur: number | null } {
  const valeur = parserNombre(brut);
  if (valeur === null) return { ok: false, valeur: null };
  return { ok: Math.abs(valeur - saisie.attendu) <= saisie.tolerance + 1e-9, valeur };
}

export function corrigeF9Exercice(): { pc: number; ss: number } {
  const calcul = calculerPointCommande(0.25, 4, 1);
  return { pc: calcul.pc, ss: calcul.ss };
}

export function corrigeF10Exercice(): { hebdo: number; campagne: number } {
  const prix = pieceParRef("P-REM-04").prix_unitaire_eur;
  const hebdo = coutPossessionF10(2, 0, prix);
  return { hebdo, campagne: round2(hebdo * 8) };
}

export function corrigeF11Exercice(): { pente: number; alerte: number; critique: number; semaineAlerte: number } {
  const pente = penteTendance(3.0, 4.0, 2);
  const alerte = semainesAvantSeuil(4.0, pente, SEUIL_ALERTE_MM_S);
  const critique = semainesAvantSeuil(4.0, pente, SEUIL_CRITIQUE_MM_S);
  return { pente, alerte: round1(alerte), critique: round1(critique), semaineAlerte: 4 };
}

export interface QuestionLectureN3 {
  id: string;
  famille: "accumulations" | "ai_ao" | "vibratoire" | "possession" | "decision";
  enonce: string;
  choix: { id: string; texte: string }[];
  reponse: string;
  essais: number;
  resolu: boolean;
  correctionAffichee: boolean;
  reponseSaisie: string | null;
}

export interface PreuveN3 {
  id: "pc" | "vibratoire" | "possession";
  libelle: string;
  attendu: number;
  tolerance: number;
  points: number;
  essais: number;
  resolu: boolean;
  correctionAffichee: boolean;
  valeurSaisie: number | null;
}

export function preuvePcN3(c: number, delai: number, qInter: number): PreuveN3 {
  const calcul = calculerPointCommande(c, delai, qInter);
  return {
    id: "pc",
    libelle: "Point de commande",
    attendu: calcul.pc,
    tolerance: 0,
    points: 4,
    essais: 0,
    resolu: false,
    correctionAffichee: false,
    valeurSaisie: null,
  };
}

export function preuveVibratoireN3(v: number, pente: number): PreuveN3 {
  return {
    id: "vibratoire",
    libelle: "Semaines avant le seuil d'alerte",
    attendu: round1(semainesAvantSeuil(v, pente, SEUIL_ALERTE_MM_S)),
    tolerance: 0.1,
    points: 2,
    essais: 0,
    resolu: false,
    correctionAffichee: false,
    valeurSaisie: null,
  };
}

export function preuvePossessionN3(): PreuveN3 {
  return {
    id: "possession",
    libelle: "Possession hebdomadaire d'un P-REM-04 (€)",
    attendu: 23,
    tolerance: 0.5,
    points: 2,
    essais: 0,
    resolu: false,
    correctionAffichee: false,
    valeurSaisie: null,
  };
}

export function questionsBilanN3(tour: number, ctx: {
  absorbeH: number;
  repercuteH: number;
  ai: number | null;
  ao: number;
  pente: number | null;
  v: number | null;
}): QuestionLectureN3[] {
  const questions: QuestionLectureN3[] = [];
  questions.push({
    id: `acc-${tour}`,
    famille: "accumulations",
    enonce: "Une panne hors remplisseuse dure 6 min. Combien de temps est répercuté sur la ligne ?",
    choix: [
      { id: "zero", texte: "0 min : les 10 min d'accumulation absorbent l'arrêt." },
      { id: "six", texte: "6 min : tout l'arrêt est répercuté." },
      { id: "dix", texte: "10 min, forfait fixe." },
    ],
    reponse: "zero",
    essais: 0,
    resolu: false,
    correctionAffichee: false,
    reponseSaisie: null,
  });
  if (ctx.ai !== null) {
    questions.push({
      id: `aiao-${tour}`,
      famille: "ai_ao",
      enonce: "Pourquoi Ai peut-il être supérieur à Ao sur une machine ?",
      choix: [
        { id: "attente", texte: "Ao compte aussi la détection, l'attente logistique et la remise en service." },
        { id: "trs", texte: "Parce que le TRS remplace l'Ao au niveau 3." },
        { id: "goulot", texte: "Parce que seul le goulot a un Ai." },
      ],
      reponse: "attente",
      essais: 0,
      resolu: false,
      correctionAffichee: false,
      reponseSaisie: null,
    });
  }
  if (ctx.pente !== null && ctx.v !== null) {
    questions.push({
      id: `vib-${tour}`,
      famille: "vibratoire",
      enonce: `La tendance REM-M3 est de ${ctx.pente.toFixed(2)} mm/s/semaine, mesure ${ctx.v.toFixed(2)} mm/s. Que faire si l'on approche 4,5 mm/s ?`,
      choix: [
        { id: "commander", texte: "Commander P-REM-04 et préparer l'intervention du samedi." },
        { id: "attendre", texte: "Attendre 7,1 mm/s : sous ce seuil la casse est impossible, donc rien à faire." },
        { id: "arreter", texte: "Arrêter la ligne tout de suite pour mesurer à l'arrêt." },
      ],
      reponse: "commander",
      essais: 0,
      resolu: false,
      correctionAffichee: false,
      reponseSaisie: null,
    });
  }
  if (tour >= 6) {
    questions.push({
      id: `poss-${tour}`,
      famille: "possession",
      enonce: "Surstocker 1 P-REM-04 coûte 23 €/semaine. Face à 64 800 € de casse, quelle décision ?",
      choix: [
        { id: "tenir", texte: "Accepter la possession : 184 € sur 8 semaines restent très inférieurs à la casse." },
        { id: "zero", texte: "Garder le stock à 0 jusqu'à la casse pour économiser 184 €." },
        { id: "express", texte: "Ne jamais commander : l'express de 16 h suffit toujours." },
      ],
      reponse: "tenir",
      essais: 0,
      resolu: false,
      correctionAffichee: false,
      reponseSaisie: null,
    });
  }
  return questions.slice(0, 4);
}

export interface ExerciceAtelierN3 {
  enonce: string;
  saisies: readonly SaisieFormationN3[];
}

export function exerciceAtelierN3(): ExerciceAtelierN3 {
  return {
    enonce:
      "Atelier final : PC d'une pièce c = 0,25, D = 4 ; possession d'1 P-REM-04 sur 8 semaines ; semaines avant alerte si 4,0 mm/s et p = 0,5.",
    saisies: [
      { id: "pc", libelle: "PC", attendu: 2, tolerance: 0 },
      { id: "poss", libelle: "Possession 8 semaines (€)", attendu: 184, tolerance: 0.5 },
      { id: "alerte", libelle: "Semaines avant alerte", attendu: 1, tolerance: 0.1 },
    ],
  };
}

export function creditTentative(resolu: boolean, correctionAffichee: boolean, essais: number): number {
  if (!resolu || correctionAffichee) return 0;
  return essais === 0 ? 1 : 0.5;
}

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}
