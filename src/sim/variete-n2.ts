import { graineDepuisTexte } from "./prng";
import type { ModeDefaillance } from "./types";
import { NIVEAU_2 } from "./niveau2-regles";

/**
 * Variété de la semaine, préventif du samedi et âge initial d'usure.
 * Les arbitrages ne donnent pas de points : le barème reste 18 / 5 / 2.
 * La main-d'œuvre du samedi (50 €/h) est hors enveloppe de 15 000 €.
 * Seules les pièces entrent dans le plafond de 7 000 € et dans l'enveloppe.
 * L'âge initial 300–400 h est une surcharge du niveau 2 : usine.json n'est pas modifié.
 */
export const TAUX_MO_SAMEDI = 50;
export const AGE_USURE_MIN_H = 300;
export const AGE_USURE_MAX_H = 400;

export type DomaineAction = "mecanique" | "electrique";

export interface ActionPreventif {
  id: string;
  libelle: string;
  heures: number;
  domaine: DomaineAction;
  /** Visite électrique : habilitation BR, donc Sofia. */
  habilitation: "BR" | null;
  technicien: "sofia" | "lucas";
  piece: { ref: string; prix: number } | null;
  modes: readonly string[];
  /** Vrai seulement pour un remplacement d'organe d'usure, β > 1. */
  remplacement: boolean;
  /** Heures d'âge retirées sur une visite ou une ronde. 0 si remplacement. */
  reductionAgeH: number;
}

export interface TacheSemaine {
  tour: number;
  titre: string;
  enonce: string;
  /** Vide pour S1, S3 (le préventif est le choix) et S4 (le diagnostic est déjà sur la panne). */
  choix: readonly { id: string; texte: string }[];
  reponseReference: string | null;
}

export interface LigneArbitrage {
  tour: number;
  choix: string;
}

export interface LignePreventif {
  tour: number;
  action: string | null;
}

export interface EtatVariete {
  arbitrages: LigneArbitrage[];
  preventifs: LignePreventif[];
  /** Main-d'œuvre du samedi, hors enveloppe et hors coût noté. */
  moSamediEur: number;
}

export const ACTIONS_PREVENTIF: readonly ActionPreventif[] = [
  {
    id: "lame-far-m2",
    libelle: "Remplacement de la lame FAR-M2",
    heures: 1,
    domaine: "mecanique",
    habilitation: null,
    technicien: "lucas",
    piece: { ref: "P-FAR-02", prix: 150 },
    modes: ["FAR-M2"],
    remplacement: true,
    reductionAgeH: 0,
  },
  {
    id: "couple-bou-m1",
    libelle: "Contrôle du couple et graissage BOU-M1",
    heures: 2,
    domaine: "mecanique",
    habilitation: null,
    technicien: "lucas",
    piece: null,
    modes: ["BOU-M1"],
    remplacement: false,
    reductionAgeH: 80,
  },
  {
    id: "ronde-meca",
    libelle: "Ronde mécanique approfondie (CON-M2, REM-M3, SOU-M2)",
    heures: 2,
    domaine: "mecanique",
    habilitation: null,
    technicien: "lucas",
    piece: null,
    modes: ["CON-M2", "REM-M3", "SOU-M2"],
    remplacement: false,
    reductionAgeH: 40,
  },
  {
    id: "visite-elec",
    libelle: "Visite électrique et nettoyage des capteurs et borniers (ETI-M1, FAR-M1, SOU-M1)",
    heures: 1.5,
    domaine: "electrique",
    habilitation: "BR",
    technicien: "sofia",
    piece: null,
    modes: ["ETI-M1", "FAR-M1", "SOU-M1"],
    remplacement: false,
    reductionAgeH: 40,
  },
  {
    id: "brosse-eti-m2",
    libelle: "Remplacement optionnel de la brosse ETI-M2",
    heures: 1.5,
    domaine: "mecanique",
    habilitation: null,
    technicien: "lucas",
    piece: { ref: "P-ETI-02", prix: 120 },
    modes: ["ETI-M2"],
    remplacement: true,
    reductionAgeH: 0,
  },
];

const TACHES: readonly TacheSemaine[] = [
  {
    tour: 2,
    titre: "Arbitrage production / maintenance",
    enonce: "Le chef de production demande un créneau. Tu le laisses à la production, ou tu le gardes pour la maintenance du samedi ?",
    choix: [
      { id: "production", texte: "Production : pas d'action préventive samedi cette semaine." },
      { id: "maintenance", texte: "Maintenance : le préventif samedi choisi peut avoir lieu." },
    ],
    reponseReference: "maintenance",
  },
  {
    tour: 3,
    titre: "Préventif du samedi",
    enonce: "Choisis 0 ou 1 action pour samedi. Un seul technicien. La main-d'œuvre à 50 €/h reste hors enveloppe. Seules les pièces entrent dans les 7 000 € et les 15 000 €.",
    choix: [],
    reponseReference: null,
  },
  {
    tour: 4,
    titre: "Diagnostic sur symptômes",
    enonce: "Chaque panne arrive avec ses symptômes. Tu identifies la famille, puis le mode, avant d'intervenir.",
    choix: [],
    reponseReference: null,
  },
  {
    tour: 5,
    titre: "Technicien malade ou outil manquant",
    enonce: "Une panne tombe alors que le spécialiste est pris ou qu'un outil manque. Tu décides de la tactique de la semaine.",
    choix: [
      { id: "reaffecter", texte: "Réaffecter à l'autre spécialité (hors spécialité : +25 % sur la réparation active)." },
      { id: "sous-traiter", texte: "Sous-traiter : pas de majoration hors spécialité, déplacement facturé." },
      { id: "depanner", texte: "Dépanner en provisoire quand le mode l'autorise, et noter le curatif de samedi." },
    ],
    reponseReference: "reaffecter",
  },
  {
    tour: 6,
    titre: "Arbitrage de stock",
    enonce: "Une référence approche du plafond de 7 000 €. Tu arbitres le délai, sans passer la commande à la place du bon.",
    choix: [
      { id: "standard", texte: "Standard : délai de la pièce, prix catalogue, dans le plafond." },
      { id: "express", texte: "Express : plus court, +50 %, hors plafond pièces mais dans l'enveloppe." },
      { id: "attendre", texte: "Attendre : rien ne part tant que le stock mini n'est pas repris au bon." },
    ],
    reponseReference: "standard",
  },
  {
    tour: 7,
    titre: "Diagnostic électrique",
    enonce: "Défaut électrique : console ou VAT. Quel geste retiens-tu ?",
    choix: [
      { id: "lecture", texte: "Lire le code à la console, puis VAT : auto-test, mesure, auto-test. Le multimètre ne remplace pas le VAT." },
      { id: "multimetre", texte: "Mesurer au multimètre à la place du VAT." },
      { id: "reset", texte: "Reset sans lire le code ni vérifier l'absence de tension." },
    ],
    reponseReference: "lecture",
  },
  {
    tour: 8,
    titre: "Décision de synthèse",
    enonce: "Dernière semaine. Les calculs du bilan restent notés comme avant. Ta décision finale, elle, n'ajoute pas de point.",
    choix: [
      { id: "fiabilite", texte: "Privilégier la fiabilité des organes d'usure." },
      { id: "cout", texte: "Privilégier le coût, dans l'enveloppe de 15 000 €." },
      { id: "trs", texte: "Privilégier le TRS de la ligne." },
    ],
    reponseReference: "fiabilite",
  },
];

const PAR_ACTION = new Map(ACTIONS_PREVENTIF.map((action) => [action.id, action]));

export function varieteInitiale(): EtatVariete {
  return { arbitrages: [], preventifs: [], moSamediEur: 0 };
}

export function tacheSemaine(tour: number): TacheSemaine | null {
  return TACHES.find((tache) => tache.tour === tour) ?? null;
}

export function arbitrageReference(tour: number): string | null {
  return tacheSemaine(tour)?.reponseReference ?? null;
}

export function actionPreventif(id: string): ActionPreventif {
  const action = PAR_ACTION.get(id);
  if (!action) throw new Error(`Préventif inconnu : ${id}`);
  return action;
}

export function estActionPreventif(id: string): boolean {
  return PAR_ACTION.has(id);
}

export function mainOeuvreSamedi(action: ActionPreventif): number {
  return Math.round(action.heures * TAUX_MO_SAMEDI * 100) / 100;
}

export function choixArbitrageValide(tour: number, choix: string | undefined): boolean {
  const tache = tacheSemaine(tour);
  if (!tache || tache.choix.length === 0) return choix === undefined || choix === "";
  return tache.choix.some((item) => item.id === choix);
}

/**
 * Surcharge du niveau 2. β ≤ 1 et l'électrique restent à 0.
 * Les organes d'usure mécanique (β > 1) démarrent entre 300 et 400 h.
 * usine.json ne contient pas cet âge : il est calculé ici.
 */
export function ageInitialNiveau2(mode: Pick<ModeDefaillance, "id_mode" | "beta" | "specialite">): number {
  if (mode.specialite !== "mecanique" || mode.beta <= 1) return 0;
  const tirage = graineDepuisTexte(`age-n2:${mode.id_mode}`);
  const largeur = AGE_USURE_MAX_H - AGE_USURE_MIN_H;
  return AGE_USURE_MIN_H + (tirage % (largeur + 1));
}

export function plafondPiecesDepasse(cumulPieces: number, prix: number): boolean {
  return cumulPieces + prix > NIVEAU_2.plafondPiecesEur + 1e-9;
}

export function varieteValide(etat: EtatVariete | undefined): etat is EtatVariete {
  if (!etat || !Array.isArray(etat.arbitrages) || !Array.isArray(etat.preventifs)) return false;
  if (typeof etat.moSamediEur !== "number") return false;
  return etat.preventifs.every((ligne) => ligne.action === null || estActionPreventif(ligne.action));
}
