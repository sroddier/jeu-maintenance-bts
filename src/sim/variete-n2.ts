import { TECHNICIENS_N2 } from "./niveau2-regles";
import type { ModeDefaillance } from "./types";
import { usine } from "./usine";

/**
 * Une tâche courte par semaine, de S2 à S8. La semaine 1 reste le goulot et le bon.
 * Le préventif du samedi se choisit en S3, puis à nouveau en S4–S8 (0 ou 1 action).
 * Aucune de ces tâches ne change le barème 18 / 5 / 2.
 */

/** Heures supplémentaires du catalogue : 50 €/h. Hors enveloppe de 15 000 €. */
export const TAUX_SAMEDI_EUR_H = 50;

export type DomainePreventif = "mecanique" | "electrique";

export interface ActionPreventive {
  id: string;
  titre: string;
  detail: string;
  dureeH: number;
  domaine: DomainePreventif;
  /** BR : seule Sofia peut la faire. */
  habilitation: "BR" | null;
  /** Prix catalogue de la pièce. 0 si la visite ne consomme rien. */
  coutPiecesEur: number;
  piece: string | null;
  /** Remise à neuf, réservée aux organes β > 1. */
  remplacements: readonly string[];
  /** Recul d'usure, sans remise à neuf. */
  reductions: readonly { modeId: string; heures: number }[];
  /** Prochain défaut repoussé, et détection allégée une fois. */
  detections: readonly string[];
  reportH: number;
  modePrincipal: string;
}

export const ACTIONS_PREVENTIVES: readonly ActionPreventive[] = [
  {
    id: "lame-far-m2",
    titre: "Lame FAR-M2",
    detail: "Remplacement systématique de la lame de coupe. 1 h, mécanique, 150 € (P-FAR-02).",
    dureeH: 1,
    domaine: "mecanique",
    habilitation: null,
    coutPiecesEur: 150,
    piece: "P-FAR-02",
    remplacements: ["FAR-M2"],
    reductions: [],
    detections: [],
    reportH: 0,
    modePrincipal: "FAR-M2",
  },
  {
    id: "couple-bou-m1",
    titre: "Contrôle couple et graissage BOU-M1",
    detail: "Contrôle du couple de vissage et graissage de la tête. 2 h, mécanique, sans pièce.",
    dureeH: 2,
    domaine: "mecanique",
    habilitation: null,
    coutPiecesEur: 0,
    piece: null,
    remplacements: [],
    reductions: [{ modeId: "BOU-M1", heures: 150 }],
    detections: [],
    reportH: 0,
    modePrincipal: "BOU-M1",
  },
  {
    id: "ronde-meca",
    titre: "Ronde mécanique approfondie",
    detail: "CON-M2, REM-M3 et SOU-M2 : contrôle d'usure. 2 h, mécanique, sans pièce.",
    dureeH: 2,
    domaine: "mecanique",
    habilitation: null,
    coutPiecesEur: 0,
    piece: null,
    remplacements: [],
    reductions: [
      { modeId: "CON-M2", heures: 100 },
      { modeId: "REM-M3", heures: 100 },
      { modeId: "SOU-M2", heures: 100 },
    ],
    detections: ["CON-M2", "REM-M3", "SOU-M2"],
    reportH: 0,
    modePrincipal: "CON-M2",
  },
  {
    id: "visite-elec",
    titre: "Visite électrique",
    detail: "Nettoyage des capteurs et borniers ETI-M1, FAR-M1 et SOU-M1. 1,5 h, électricité, habilitation BR.",
    dureeH: 1.5,
    domaine: "electrique",
    habilitation: "BR",
    coutPiecesEur: 0,
    piece: null,
    remplacements: [],
    reductions: [],
    detections: ["ETI-M1", "FAR-M1", "SOU-M1"],
    reportH: 40,
    modePrincipal: "ETI-M1",
  },
  {
    id: "brosse-eti-m2",
    titre: "Brosse ETI-M2",
    detail: "Remplacement de la brosse de pose. 1,5 h, mécanique, 120 € (P-ETI-02).",
    dureeH: 1.5,
    domaine: "mecanique",
    habilitation: null,
    coutPiecesEur: 120,
    piece: "P-ETI-02",
    remplacements: ["ETI-M2"],
    reductions: [],
    detections: [],
    reportH: 0,
    modePrincipal: "ETI-M2",
  },
];

export type EffetArbitrage =
  | { type: "aucun" }
  | { type: "reduire-age"; modeId: string; heures: number }
  | { type: "preventif"; actionId: string | null }
  | { type: "sous-traiter"; modeId: string; heures: number }
  | { type: "depannage"; modeId: string; delaiH: number }
  | { type: "commander"; ref: string; delai: "standard" | "express" };

export interface ChoixArbitrage {
  id: string;
  texte: string;
  effet: EffetArbitrage;
  retour: string;
  /** Diagnostic : la réponse qui correspond au symptôme. */
  juste?: boolean;
}

export interface TacheHebdo {
  tour: 2 | 3 | 4 | 5 | 6 | 7 | 8;
  id: string;
  titre: string;
  enonce: string;
  choix: readonly ChoixArbitrage[];
  reference: string;
}

const PREVENTIF_CHOIX: ChoixArbitrage[] = [
  {
    id: "aucune",
    texte: "Aucune action ce samedi.",
    effet: { type: "preventif", actionId: null },
    retour: "Samedi : pas de préventif choisi. Le remplacement des joints, s'il tombe cette semaine, reste à part.",
  },
  ...ACTIONS_PREVENTIVES.map((action) => ({
    id: action.id,
    texte: `${action.titre} — ${action.detail}`,
    effet: { type: "preventif" as const, actionId: action.id },
    retour: `Samedi retenu : ${action.titre}. Un technicien, hors ouverture. La main-d'œuvre à ${TAUX_SAMEDI_EUR_H} €/h ne rentre pas dans l'enveloppe.`,
  })),
];

export const TACHES_HEBDO: readonly TacheHebdo[] = [
  {
    tour: 2,
    id: "arbitrage-prod",
    titre: "Arbitrage production / maintenance",
    enonce:
      "Le chef de production te laisse une heure mardi sur la boucheuse, sans couper la cadence du reste de la ligne. Tu gardes le créneau pour produire, ou Lucas graisse la tête de vissage (BOU-M1) ?",
    reference: "production",
    choix: [
      {
        id: "production",
        texte: "Laisser le créneau à la production. La cadence du mardi ne bouge pas.",
        effet: { type: "aucun" },
        retour: "Créneau laissé à la production. Pas de graissage, pas de coût.",
      },
      {
        id: "maintenance",
        texte: "Lucas graisse BOU-M1 pendant ce créneau. Pas d'arrêt de ligne, pas de pièce : l'usure recule.",
        effet: { type: "reduire-age", modeId: "BOU-M1", heures: 80 },
        retour: "Lucas graisse la tête de vissage. L'usure de BOU-M1 recule de 80 h. Rien n'est imputé à l'enveloppe.",
      },
    ],
  },
  {
    tour: 3,
    id: "preventif",
    titre: "Préventif du samedi",
    enonce:
      "Samedi, hors ouverture : 0 ou 1 action, un seul technicien. La main-d'œuvre est à 50 €/h et ne rentre pas dans l'enveloppe de 15 000 €. Seules les pièces, s'il y en a, comptent dans le plafond de 7 000 € et dans l'enveloppe. Le remplacement systématique est réservé à l'usure (β > 1).",
    reference: "aucune",
    choix: PREVENTIF_CHOIX,
  },
  {
    tour: 4,
    id: "diagnostic",
    titre: "Diagnostic",
    enonce:
      "La fardeleuse sort des packs ouverts. Le film est mal coupé, la température du tunnel est normale, le four n'est pas en alarme. Quel mode retiens-tu ?",
    reference: "FAR-M2",
    choix: [
      {
        id: "FAR-M2",
        texte: "Lame de coupe émoussée — mécanique.",
        effet: { type: "aucun" },
        juste: true,
        retour: "Diagnostic juste : lame émoussée (FAR-M2). Le four n'est pas en cause. Aucun temps ajouté, la note ne change pas.",
      },
      {
        id: "FAR-M1",
        texte: "Résistance du four coupée — électrique.",
        effet: { type: "aucun" },
        retour: "Le four n'est pas en alarme et le tunnel est à température. C'est la lame (FAR-M2), pas la résistance. Pas de pénalité de note.",
      },
      {
        id: "CON-M1",
        texte: "Défaut variateur du convoyeur — électrique.",
        effet: { type: "aucun" },
        retour: "Le symptôme est sur le film, pas sur le convoyeur. C'est la lame (FAR-M2). Pas de pénalité de note.",
      },
    ],
  },
  {
    tour: 5,
    id: "arbitrage-tactique",
    titre: "Réaffecter, sous-traiter ou dépanner",
    enonce:
      "L'opérateur signale un couple de bouchage qui dérive (BOU-M1). Sofia est déjà dans l'armoire de l'étiqueteuse. Tu n'as qu'un créneau avant la fin de poste.",
    reference: "reaffecter",
    choix: [
      {
        id: "reaffecter",
        texte: "Réaffecter Wissam, mécanicien : il prend le contrôle de couple. Pas de surcoût.",
        effet: { type: "aucun" },
        retour: "Wissam prend le couple de la boucheuse. Sofia reste sur l'étiqueteuse. Pas de coût.",
      },
      {
        id: "sous-traiter",
        texte: "Sous-traiter le contrôle. Le prestataire entre dans l'enveloppe, pas dans le plafond pièces.",
        effet: { type: "sous-traiter", modeId: "BOU-M1", heures: 1 },
        retour: "Prestataire appelé pour le couple. Le coût de sous-traitance entre dans l'enveloppe, pas dans le plafond pièces.",
      },
      {
        id: "depanner",
        texte: "Dépannage provisoire : on tient la fin de poste, la dérive peut revenir sous 40 h de marche.",
        effet: { type: "depannage", modeId: "BOU-M1", delaiH: 40 },
        retour: "Dépannage provisoire de BOU-M1. Sans pièce. La dérive peut revenir après 40 h de marche.",
      },
    ],
  },
  {
    tour: 6,
    id: "arbitrage-stock",
    titre: "Arbitrage de stock",
    enonce:
      "La lame de fardeleuse (P-FAR-02, 150 €) est au stock mini. Le plafond pièces est de 7 000 €, hors motoréducteur. Tu commandes une lame en plus du bon, ou tu attends ?",
    reference: "attendre",
    choix: [
      {
        id: "attendre",
        texte: "Attendre. Le bon habituel couvre déjà le stock mini, rien de plus.",
        effet: { type: "aucun" },
        retour: "Pas de commande en plus. Le bon de la semaine reste celui du stock mini.",
      },
      {
        id: "standard",
        texte: "Commander 1 lame en standard, si le plafond de 7 000 € le permet.",
        effet: { type: "commander", ref: "P-FAR-02", delai: "standard" },
        retour: "Commande standard d'une lame, si le plafond pièces l'accepte.",
      },
      {
        id: "express",
        texte: "Commander 1 lame en express. Le supplément reste dans l'enveloppe, pas dans le plafond pièces.",
        effet: { type: "commander", ref: "P-FAR-02", delai: "express" },
        retour: "Commande express d'une lame, si le plafond pièces l'accepte. Le supplément express reste dans l'enveloppe.",
      },
    ],
  },
  {
    tour: 7,
    id: "diagnostic-elec",
    titre: "Diagnostic électrique",
    enonce:
      "Le convoyeur s'arrête une seconde et repart. La console du variateur affiche un défaut. Pas de bourrage, pas de bruit de chaîne. Que lis-tu ?",
    reference: "CON-M1",
    choix: [
      {
        id: "CON-M1",
        texte: "Le code défaut de la console : variateur ou carte d'entrées/sorties.",
        effet: { type: "aucun" },
        juste: true,
        retour: "Diagnostic juste : défaut console (CON-M1). Pas de pénalité de note.",
      },
      {
        id: "CON-M2",
        texte: "Chaîne allongée, saut de maillon.",
        effet: { type: "aucun" },
        retour: "Pas de bruit de chaîne. Le défaut est sur la console : CON-M1, pas l'allongement. Pas de pénalité de note.",
      },
      {
        id: "ETI-M1",
        texte: "Cellule de détection d'étiquette.",
        effet: { type: "aucun" },
        retour: "L'alarme est sur le variateur du convoyeur, pas sur l'étiqueteuse. C'est CON-M1. Pas de pénalité de note.",
      },
    ],
  },
  {
    tour: 8,
    id: "synthese",
    titre: "Synthèse",
    enonce:
      "Dernière décision, avant le bilan chiffré de la semaine. Elle n'entre pas dans les 18 points. Pour la campagne suivante, où mets-tu l'effort du service ?",
    reference: "usure-meca",
    choix: [
      {
        id: "usure-meca",
        texte: "L'usure mécanique : lame, brosse, couple de bouchage, rondes du samedi.",
        effet: { type: "aucun" },
        retour: "Effort retenu : l'usure mécanique. Le bilan chiffré de la semaine reste à part.",
      },
      {
        id: "stock",
        texte: "Le stock : rester sous le plafond de 7 000 € sans attendre la rupture.",
        effet: { type: "aucun" },
        retour: "Effort retenu : le stock et le plafond pièces. Le bilan chiffré de la semaine reste à part.",
      },
      {
        id: "elec",
        texte: "Le diagnostic électrique : console, capteurs, habilitation BR de Sofia.",
        effet: { type: "aucun" },
        retour: "Effort retenu : le diagnostic électrique. Le bilan chiffré de la semaine reste à part.",
      },
    ],
  },
];

export function tacheDuTour(tour: number): TacheHebdo | null {
  return TACHES_HEBDO.find((tache) => tache.tour === tour) ?? null;
}

export function actionParId(id: string): ActionPreventive | null {
  return ACTIONS_PREVENTIVES.find((action) => action.id === id) ?? null;
}

export function choixTache(tache: TacheHebdo, id: string): ChoixArbitrage | null {
  return tache.choix.find((choix) => choix.id === id) ?? null;
}

/** Un technicien. Visite BR : Sofia, sinon personne. Mécanique : Lucas, sinon Wissam. */
export function technicienPreventif(action: ActionPreventive, maladeId: string | null): string | null {
  const sains = TECHNICIENS_N2.filter((tech) => tech.id !== maladeId);
  if (action.habilitation === "BR") return sains.find((tech) => tech.id === "sofia")?.id ?? null;
  return sains.find((tech) => tech.specialite === "mecanique")?.id ?? null;
}

export function coutMainOeuvreSamedi(dureeH: number): number {
  return Math.round(dureeH * TAUX_SAMEDI_EUR_H * 100) / 100;
}

export function coutSousTraitanceArbitrage(heures: number): number {
  return Math.round((heures * usine.couts.sous_traitance_eur_par_h + usine.couts.sous_traitance_deplacement_eur) * 100) / 100;
}

export function modeCatalogue(modeId: string): ModeDefaillance | null {
  for (const eq of usine.equipements) {
    const mode = eq.modes.find((item) => item.id_mode === modeId);
    if (mode) return mode;
  }
  return null;
}
