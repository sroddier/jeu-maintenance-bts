import { formatEuros, formatHeures, formatNombre, formatPourcent } from "./format";
import { parserNombre } from "./saisie";
import { MENTION_PREUVE_GMAO, MENTION_REMPLI_PAR_LE_JEU, type ChampCalcul } from "./saisie-niveau2";

/**
 * Formations et badges du niveau 2.
 *
 * Cette PR : les 8 formations, leurs formules, et le moment où l'écran s'ouvre.
 * La formation ne modifie ni la partie, ni le score.
 *
 * Prévu pour la PR 2, non branché au bilan ni à la sauvegarde :
 * - `badgeRequisPourChamp` : tant que le badge manque, le jeu remplira le champ ;
 * - `capacite` et `niveauSalaireCosmetique` : carte du joueur, niveau 1 à 9 ;
 * - les badges devront vivre dans la sauvegarde et repartir de zéro à chaque tentative.
 *
 * Les colonnes du tableur partent de `colonnesBadgesPrevu`.
 * La justesse des calculs vaut 0 si aucun champ n'entre dans la moyenne.
 */

export const IDS_FORMATIONS = ["F1", "F2", "F3", "F4", "F5", "F6", "F7", "F8"] as const;
export type IdFormation = (typeof IDS_FORMATIONS)[number];

export type MomentFormation = "avant-goulot" | "bilan";
export type FormatFormation = "complet" | "rappel";

export interface SaisieFormation {
  id: string;
  libelle: string;
  /** Nombre, ou texte exact pour la machine du goulot. */
  attendu: number | string;
  tolerance: number;
  /** Indice à la première erreur : l'erreur type de l'expert. */
  erreurType: string;
  /** Réponse affichée à la deuxième erreur. */
  correction: string;
  /** Intervalle fermé. S'il est présent, il remplace attendu ± tolérance. */
  bornes?: { min: number; max: number };
  /** Valeur fausse reconnue, avec son message. */
  pieges?: readonly { valeur: number | string; message: string }[];
}

export interface ExempleFormation {
  donnees: string;
  etapes: readonly string[];
}

export interface ExerciceFormation {
  enonce: string;
  consigne: string;
  messageCle?: string;
  saisies: readonly SaisieFormation[];
}

export interface FormationN2 {
  id: IdFormation;
  nom: string;
  badge: string;
  /** Libellé de la carte du joueur (PR 2). */
  capacite: string;
  indicateur: string;
  format: FormatFormation;
  tour: number;
  moment: MomentFormation;
  prerequis: readonly IdFormation[];
  prerequisConseilles: readonly IdFormation[];
  /**
   * true seulement pour F8 : le bilan garde le coût d'arrêt.
   * La formation va plus loin, sans nouveau champ.
   */
  approfondissement: boolean;
  formule: string;
  termes: string;
  piege: string;
  encart?: string;
  exemple: ExempleFormation;
  exercice: ExerciceFormation;
}

export interface EtatFormations {
  /** Ordre d'obtention. */
  badges: IdFormation[];
  /** Passées et non obtenues. La plus ancienne est en tête. */
  reportees: IdFormation[];
  /** Déjà ouvertes pendant `tourSuivi`. */
  proposeesCeTour: IdFormation[];
  tourSuivi: number;
}

export interface ResultatSaisieFormation {
  ok: boolean;
  valeur: number | string | null;
  indice: string;
  correction: string;
}

export interface TentativeFormation {
  essais: number;
  resolu: boolean;
  correctionAffichee: boolean;
  message: string | null;
}

/** Colonnes à ajouter en fin de ligne au tableur (PR 3, non envoyées). */
export interface ColonnesBadgesPrevu {
  /** Exemple : « F1, F2, F4 ». */
  badgesObtenus: string;
  /** De 0 à 8. */
  nombreBadges: number;
}

const HEURES_SEMAINE = 80;
const TAUX_MO = 40;
const TAUX_ARRET = 1200;
const PRIX_REBUT = 0.2;

export interface MachineCadence {
  nom: string;
  cadenceBh: number;
}

export interface GoulotLigne {
  nom: string;
  cadenceBh: number;
  parSemaine: number;
}

export interface BilanMtbf {
  n: number;
  sommeTA: number;
  sommeTBF: number;
  mtbf: number;
}

export interface BilanTrs {
  tf: number;
  tn: number;
  tu: number;
  do: number;
  tp: number;
  tq: number;
  trs: number;
}

export interface BilanCoutDefaillance {
  ta: number;
  mo: number;
  direct: number;
  arret: number;
  rebutsEur: number;
  indirect: number;
  total: number;
}

export interface DonneesCoutDefaillance {
  detectionH: number;
  attenteH: number;
  reparationH: number;
  remiseH: number;
  techniciens: number;
  piecesEur: number;
  rebuts: number;
}

/** Goulot = plus faible cadence nominale. Capacité semaine = cadence × 80 h. */
export function repererGoulot(machines: readonly MachineCadence[]): GoulotLigne {
  const goulot = machines.reduce((plusFaible, machine) =>
    machine.cadenceBh < plusFaible.cadenceBh ? machine : plusFaible,
  );
  return {
    nom: goulot.nom,
    cadenceBh: goulot.cadenceBh,
    parSemaine: goulot.cadenceBh * HEURES_SEMAINE,
  };
}

/** MTBF = (Tr − ΣTA) / N. TA = détection + attente + réparation active + remise. */
export function calculerMtbf(tr: number, taParPanne: readonly number[]): BilanMtbf {
  const n = taParPanne.length;
  const sommeTA = taParPanne.reduce((somme, ta) => somme + ta, 0);
  const sommeTBF = tr - sommeTA;
  return { n, sommeTA, sommeTBF, mtbf: sommeTBF / n };
}

/** MTTR = Σ réparations actives / N. L'attente n'y entre pas. */
export function calculerMttr(reparationsActives: readonly number[]): number {
  const n = reparationsActives.length;
  return reparationsActives.reduce((somme, h) => somme + h, 0) / n;
}

/** MDT = ΣTA / N. */
export function calculerMdt(taParPanne: readonly number[]): number {
  const n = taParPanne.length;
  return taParPanne.reduce((somme, ta) => somme + ta, 0) / n;
}

/** Ai = MTBF / (MTBF + MTTR), en %. */
export function calculerAi(mtbfH: number, mttrH: number): number {
  return (mtbfH / (mtbfH + mttrH)) * 100;
}

/** Ao = (Tr − ΣTA) / Tr, en %. */
export function calculerAo(tr: number, sommeTa: number): number {
  return ((tr - sommeTa) / tr) * 100;
}

/** Ao = MTBF / (MTBF + MDT), en %. */
export function calculerAoDepuisMdt(mtbfH: number, mdtH: number): number {
  return (mtbfH / (mtbfH + mdtH)) * 100;
}

/** A_ligne = (Tr − ΣTA de toutes les machines) / Tr, en %. Pannes sans chevauchement. */
export function calculerALigne(tr: number, taMachines: readonly number[]): { sommeTA: number; aLigne: number } {
  const sommeTA = taMachines.reduce((somme, ta) => somme + ta, 0);
  return { sommeTA, aLigne: ((tr - sommeTA) / tr) * 100 };
}

/** Approximation : produit des Ao. Surestime la ligne en série. */
export function produitDesAo(tr: number, taMachines: readonly number[]): number {
  const produit = taMachines.reduce((acc, ta) => acc * ((tr - ta) / tr), 1);
  return produit * 100;
}

export function calculerTrs(entree: {
  tr: number;
  pannesH: number;
  induitsH: number;
  formatsH: number;
  produites: number;
  bonnes: number;
  cadenceBh: number;
}): BilanTrs {
  const tf = entree.tr - entree.pannesH - entree.induitsH - entree.formatsH;
  const tn = entree.produites / entree.cadenceBh;
  const tu = entree.bonnes / entree.cadenceBh;
  return {
    tf,
    tn,
    tu,
    do: (tf / entree.tr) * 100,
    tp: (tn / tf) * 100,
    tq: (tu / tn) * 100,
    trs: (tu / entree.tr) * 100,
  };
}

/**
 * Coût d'une défaillance, plus large que le coût d'arrêt du bilan.
 * MO = (réparation active + remise en service) × techniciens × 40 €/h.
 * Indirect = TA × 1 200 €/h + rebuts × 0,20 €.
 */
export function calculerCoutDefaillance(d: DonneesCoutDefaillance): BilanCoutDefaillance {
  const ta = d.detectionH + d.attenteH + d.reparationH + d.remiseH;
  const mo = (d.reparationH + d.remiseH) * d.techniciens * TAUX_MO;
  const direct = mo + d.piecesEur;
  const arret = ta * TAUX_ARRET;
  const rebutsEur = d.rebuts * PRIX_REBUT;
  const indirect = arret + rebutsEur;
  return { ta, mo, direct, arret, rebutsEur, indirect, total: direct + indirect };
}

const EXEMPLE_F1: readonly MachineCadence[] = [
  { nom: "A", cadenceBh: 9000 },
  { nom: "B", cadenceBh: 7500 },
  { nom: "C", cadenceBh: 8200 },
  { nom: "D", cadenceBh: 12000 },
];

const EXERCICE_F1: readonly MachineCadence[] = [
  { nom: "A", cadenceBh: 14000 },
  { nom: "B", cadenceBh: 9600 },
  { nom: "C", cadenceBh: 10500 },
  { nom: "D", cadenceBh: 11000 },
  { nom: "E", cadenceBh: 9800 },
];

const TA_EXEMPLE_F2 = [0.25 + 0 + 1.5 + 0.25, 0.25 + 0 + 1.5 + 0.25];
const TA_EXERCICE_F2 = [0.25 + 0 + 2 + 0.25, 0.25 + 10 + 2 + 0.25];
const REP_EXEMPLE_F3 = [1.5, 1.5];
const REP_EXERCICE_F3 = [2, 2];

const TA_EXEMPLE_F6 = [4, 8, 2, 6, 1, 1];
const TA_EXERCICE_F6 = [2, 6, 1, 3, 0.5, 0.5];

const EXEMPLE_F7 = {
  tr: 80,
  pannesH: 8,
  induitsH: 4,
  formatsH: 4,
  produites: 576000,
  bonnes: 570240,
  cadenceBh: 10000,
};

const EXERCICE_F7 = {
  tr: 160,
  pannesH: 12,
  induitsH: 8,
  formatsH: 4,
  produites: 1224000,
  bonnes: 1199520,
  cadenceBh: 10000,
};

const EXEMPLE_F8: DonneesCoutDefaillance = {
  detectionH: 0.5,
  attenteH: 0,
  reparationH: 3,
  remiseH: 0.5,
  techniciens: 1,
  piecesEur: 450,
  rebuts: 100,
};

const EXERCICE_F8: DonneesCoutDefaillance = {
  detectionH: 0.25,
  attenteH: 10,
  reparationH: 2,
  remiseH: 0.25,
  techniciens: 1,
  piecesEur: 900,
  rebuts: 200,
};

export const EXEMPLES_EXPERT = {
  f1: EXEMPLE_F1,
  exerciceF1: EXERCICE_F1,
  taExempleF2: TA_EXEMPLE_F2,
  taExerciceF2: TA_EXERCICE_F2,
  repExempleF3: REP_EXEMPLE_F3,
  repExerciceF3: REP_EXERCICE_F3,
  taExempleF6: TA_EXEMPLE_F6,
  taExerciceF6: TA_EXERCICE_F6,
  f7: EXEMPLE_F7,
  exerciceF7: EXERCICE_F7,
  f8: EXEMPLE_F8,
  exerciceF8: EXERCICE_F8,
};

function saisieNombre(
  id: string,
  libelle: string,
  attendu: number,
  tolerance: number,
  erreurType: string,
  correction: string,
): SaisieFormation {
  return { id, libelle, attendu, tolerance, erreurType, correction };
}

const goulotExercice = repererGoulot(EXERCICE_F1);
const mtbfExercice = calculerMtbf(240, TA_EXERCICE_F2);
const mttrExercice = calculerMttr(REP_EXERCICE_F3);
const mdtExercice = calculerMdt(TA_EXERCICE_F2);
const aoExercice = calculerAo(240, mtbfExercice.sommeTA);
const aLigneExercice = calculerALigne(80, TA_EXERCICE_F6);
const trsExercice = calculerTrs(EXERCICE_F7);
const coutExercice = calculerCoutDefaillance(EXERCICE_F8);

export const FORMATIONS_N2: readonly FormationN2[] = [
  {
    id: "F1",
    nom: "Trouver le maillon faible",
    badge: "Œil du goulot",
    capacite: "Repérer le goulot",
    indicateur: "Goulot",
    format: "complet",
    tour: 1,
    moment: "avant-goulot",
    prerequis: [],
    prerequisConseilles: [],
    approfondissement: false,
    formule: "Sur une ligne en série, le goulot est la machine qui a la plus faible cadence nominale (b/h).",
    termes: "La capacité de la ligne est la cadence du goulot. Sur une semaine : cadence du goulot × 80 h.",
    piege: "Le piège de l'exercice est la machine E, à 9 800 b/h : elle est proche, mais le goulot est la plus faible cadence.",
    exemple: {
      donnees: "Ligne fictive. A : 9 000 b/h. B : 7 500 b/h. C : 8 200 b/h. D : 12 000 b/h.",
      etapes: [
        "La plus faible cadence est B, 7 500 b/h. C'est le goulot.",
        "La ligne ne peut pas aller plus vite que B : sa capacité est 7 500 b/h.",
        "Sur 80 h : 7 500 × 80 = 600 000 bouteilles. D, à 12 000 b/h, ne fait pas produire la ligne plus vite.",
      ],
    },
    exercice: {
      enonce:
        "Autre ligne fictive, cinq machines en série. A : 14 000 b/h. B : 9 600 b/h. C : 10 500 b/h. D : 11 000 b/h. E : 9 800 b/h.",
      consigne: "Nomme le goulot, sa cadence, et la capacité sur 80 h. La cadence et la semaine : ±1 bouteille.",
      saisies: [
        {
          id: "machine",
          libelle: "Machine goulot",
          attendu: goulotExercice.nom,
          tolerance: 0,
          erreurType: "Erreur type : la machine E. À 9 800 b/h, elle est proche, mais le goulot est B, la plus faible cadence.",
          correction: "Le goulot est la machine B.",
          pieges: [{ valeur: "E", message: "Erreur type : la machine E. À 9 800 b/h, elle est proche, mais le goulot est B, la plus faible cadence." }],
        },
        saisieNombre(
          "cadence",
          "Cadence du goulot (b/h)",
          goulotExercice.cadenceBh,
          1,
          "Erreur type : 9 800 b/h, la machine E. Le goulot est la plus faible cadence, 9 600 b/h.",
          `Cadence du goulot = ${formatNombre(goulotExercice.cadenceBh, 0)} b/h.`,
        ),
        saisieNombre(
          "semaine",
          "Capacité sur 80 h (bouteilles)",
          goulotExercice.parSemaine,
          1,
          "Erreur type : 9 800 × 80 = 784 000, la semaine de la machine E. La capacité est celle du goulot, 9 600 × 80.",
          `Capacité = ${formatNombre(goulotExercice.parSemaine, 0)} bouteilles par semaine.`,
        ),
      ],
    },
  },
  {
    id: "F2",
    nom: "Mesurer le temps entre deux pannes",
    badge: "Chronomètre de fiabilité",
    capacite: "Calculer le MTBF",
    indicateur: "MTBF",
    format: "rappel",
    tour: 2,
    moment: "bilan",
    prerequis: [],
    prerequisConseilles: [],
    approfondissement: false,
    formule: "MTBF = ΣTBF / N, en heures. ΣTBF = Tr − ΣTA.",
    termes: "TA = détection + attente + réparation active + remise en service. N est le nombre de pannes.",
    piege: "Diviser Tr par N oublie les heures d'arrêt. Ce n'est pas le MTBF.",
    exemple: {
      donnees: "SOU-M1, 2 semaines. Tr = 160 h. 2 pannes, chacune : TA = 0,25 + 0 + 1,5 + 0,25.",
      etapes: [
        "TA d'une panne = 2 h. Deux pannes : ΣTA = 4 h.",
        "ΣTBF = 160 − 4 = 156 h. MTBF = 156 / 2 = 78 h.",
      ],
    },
    exercice: {
      enonce: "BOU-M1, 3 semaines. Tr = 240 h. TA1 = 0,25 + 0 + 2 + 0,25. TA2 = 0,25 + 10 + 2 + 0,25.",
      consigne: "MTBF en heures. Tolérance : ±0,05 h.",
      saisies: [
        saisieNombre(
          "mtbf",
          "MTBF (h)",
          mtbfExercice.mtbf,
          0.05,
          "Erreur type : Tr / N = 120 h. Il faut d'abord retirer ΣTA.",
          `MTBF = ${formatHeures(mtbfExercice.mtbf)}.`,
        ),
      ],
    },
  },
  {
    id: "F3",
    nom: "Séparer réparation et immobilisation",
    badge: "Maître du chronomètre d'arrêt",
    capacite: "Distinguer MTTR et MDT",
    indicateur: "MTTR et MDT",
    format: "rappel",
    tour: 3,
    moment: "bilan",
    prerequis: ["F2"],
    prerequisConseilles: [],
    approfondissement: false,
    formule: "MTTR = Σ réparations actives / N. MDT = ΣTA / N.",
    termes: "La réparation active est dans les deux. Le MDT ajoute la détection, l'attente et la remise en service.",
    piege: "Mettre l'attente dans le MTTR le confond avec le MDT.",
    exemple: {
      donnees: "Les deux pannes de l'exemple MTBF. Réparation active : 1,5 h à chaque fois. ΣTA = 4 h. N = 2.",
      etapes: [
        "MTTR = (1,5 + 1,5) / 2 = 1,5 h.",
        "MDT = 4 / 2 = 2 h. L'écart de 0,5 h, c'est la détection et la remise en service.",
      ],
    },
    exercice: {
      enonce: "Les deux pannes de l'exercice MTBF. Réparation active : 2 h à chaque fois. ΣTA = 15 h. N = 2.",
      consigne: "MTTR et MDT, en heures. Tolérance : ±0,05 h.",
      saisies: [
        saisieNombre(
          "mttr",
          "MTTR (h)",
          mttrExercice,
          0.05,
          "Erreur type : MTTR avec l'attente = 7,5 h. Ça, c'est le MDT. Le MTTR ne compte que la réparation active.",
          `MTTR = ${formatHeures(mttrExercice)}.`,
        ),
        saisieNombre(
          "mdt",
          "MDT (h)",
          mdtExercice,
          0.05,
          "MDT = ΣTA / N. L'attente entre dans le MDT, pas dans le MTTR.",
          `MDT = ${formatHeures(mdtExercice)}.`,
        ),
      ],
    },
  },
  {
    id: "F4",
    nom: "Calculer la disponibilité intrinsèque",
    badge: "Analyste de l'Ai",
    capacite: "Calculer l'Ai",
    indicateur: "Ai",
    format: "rappel",
    tour: 4,
    moment: "bilan",
    prerequis: ["F2", "F3"],
    prerequisConseilles: [],
    approfondissement: false,
    formule: "Ai = MTBF / (MTBF + MTTR), en %.",
    termes: "Le MTTR ne compte que la réparation active. L'attente n'entre pas dans l'Ai.",
    piege: "Remplacer le MTTR par le MDT donne l'Ao, pas l'Ai.",
    exemple: {
      donnees: "MTBF = 78 h. MTTR = 1,5 h.",
      etapes: ["Ai = 78 / (78 + 1,5) = 78 / 79,5 = 98,1 %."],
    },
    exercice: {
      enonce: "MTBF = 112,5 h. MTTR = 2 h. La valeur exacte est 98,2533 %.",
      consigne: "Ai en %. Intervalle accepté : 98,1533 % à 98,3533 %. 98,2 % et 98,3 % passent.",
      saisies: [
        {
          ...saisieNombre(
            "ai",
            "Ai (%)",
            98.2533,
            0.1,
            "L'Ai se calcule avec le MTTR, pas avec le MDT. Ai = MTBF / (MTBF + MTTR).",
            "Ai = 98,25 % (valeur exacte 98,2533 %). L'intervalle accepté va de 98,1533 % à 98,3533 %.",
          ),
          bornes: { min: 98.1533, max: 98.3533 },
          pieges: [
            {
              valeur: 93.75,
              message:
                "Tu as pris le MDT à la place du MTTR. Avec le MDT, on trouve 93,75 % : c'est l'Ao, pas l'Ai.",
            },
          ],
        },
      ],
    },
  },
  {
    id: "F5",
    nom: "Calculer la disponibilité opérationnelle",
    badge: "Analyste de l'Ao",
    capacite: "Calculer l'Ao",
    indicateur: "Ao",
    format: "rappel",
    tour: 5,
    moment: "bilan",
    prerequis: ["F3"],
    prerequisConseilles: ["F4"],
    approfondissement: false,
    formule: "Ao = (Tr − ΣTA) / Tr = MTBF / (MTBF + MDT), en %.",
    termes: "ΣTA comprend la détection, l'attente, la réparation active et la remise en service.",
    piege: "Utiliser le MTTR à la place du MDT donne l'Ai, pas l'Ao.",
    exemple: {
      donnees: "Tr = 160 h. ΣTA = 4 h. MTBF = 78 h. MDT = 2 h.",
      etapes: [
        "Ao = 156 / 160 = 97,5 %.",
        "Contrôle : 78 / (78 + 2) = 78 / 80 = 97,5 %.",
      ],
    },
    exercice: {
      enonce: "Tr = 240 h. ΣTA = 15 h. MTBF = 112,5 h. MDT = 7,5 h.",
      consigne: "Ao en %. Tolérance : ±0,05 point.",
      messageCle: "L'écart Ai − Ao, 4,5 points, vient des 10 h d'attente, donc du stock.",
      saisies: [
        saisieNombre(
          "ao",
          "Ao (%)",
          aoExercice,
          0.05,
          "Erreur type : avec le MTTR, on trouve 98,25 %. C'est l'Ai, pas l'Ao.",
          `Ao = ${formatPourcent(aoExercice)}.`,
        ),
      ],
    },
  },
  {
    id: "F6",
    nom: "Disponibilité de la ligne en série",
    badge: "Chef de ligne",
    capacite: "Calculer A_ligne",
    indicateur: "A_ligne",
    format: "complet",
    tour: 6,
    moment: "bilan",
    prerequis: ["F5"],
    prerequisConseilles: [],
    approfondissement: false,
    formule: "A_ligne = (Tr − ΣTA de toutes les machines) / Tr, en %.",
    termes:
      "Ligne en série, sans accumulation, pannes sans chevauchement. Le produit des Ao n'est qu'une approximation : il surestime.",
    piege: "La moyenne des Ao n'est pas la disponibilité de la ligne.",
    exemple: {
      donnees: "Tr = 160 h. TA : souffleuse 4 h, remplisseuse 8 h, boucheuse 2 h, étiqueteuse 6 h, fardeleuse 1 h, conditionneuse 1 h.",
      etapes: [
        "ΣTA = 4 + 8 + 2 + 6 + 1 + 1 = 22 h.",
        "A_ligne = (160 − 22) / 160 = 138 / 160 = 86,25 %.",
        "Le produit des Ao vaut 86,94 %. Il surestime, parce qu'il suppose que les pannes peuvent se chevaucher.",
      ],
    },
    exercice: {
      enonce: "Tr = 80 h. Six machines, pannes sans chevauchement. TA : 2 h, 6 h, 1 h, 3 h, 0,5 h et 0,5 h.",
      consigne:
        "A_ligne avec la somme des TA, pas le produit des Ao. Tolérance : ±0,1 point. Le produit (84,65 %) n'est pas demandé.",
      saisies: [
        saisieNombre(
          "aligne",
          "A_ligne (%)",
          aLigneExercice.aLigne,
          0.1,
          "Erreur type : la moyenne des Ao. En série, sans chevauchement, A_ligne = (Tr − ΣTA) / Tr.",
          `A_ligne = ${formatPourcent(aLigneExercice.aLigne)}.`,
        ),
      ],
    },
  },
  {
    id: "F7",
    nom: "Décomposer le TRS",
    badge: "Pilote du TRS",
    capacite: "Décomposer le TRS",
    indicateur: "Do, Tp, Tq, TRS",
    format: "complet",
    tour: 7,
    moment: "bilan",
    prerequis: ["F1"],
    prerequisConseilles: ["F5"],
    approfondissement: false,
    formule: "TRS = Tu / Tr = Do × Tp × Tq (NF E60-182).",
    termes:
      "Tf = Tr − arrêts (pannes, induits, formats). Tn = production / cadence du goulot. Tu = bouteilles bonnes / cadence. Do = Tf / Tr. Tp = Tn / Tf. Tq = Tu / Tn.",
    piege: "La moyenne de Do, Tp et Tq n'est pas le TRS.",
    encart: "Une coupure électrique (E01) n'entre ni dans N ni dans ΣTA, mais elle réduit Tf.",
    exemple: {
      donnees:
        "Tr = 80 h. Pannes 8 h, induits 4 h, formats 4 h. 576 000 bouteilles produites, 570 240 bonnes. Cadence du goulot : 10 000 b/h.",
      etapes: [
        "Tf = 80 − 8 − 4 − 4 = 64 h. Do = 64 / 80 = 80 %.",
        "Tn = 576 000 / 10 000 = 57,6 h. Tp = 57,6 / 64 = 90 %. Tu = 570 240 / 10 000 = 57,024 h. Tq = 57,024 / 57,6 = 99 %.",
        "TRS = 57,024 / 80 = 71,28 %. C'est aussi 80 % × 90 % × 99 %.",
      ],
    },
    exercice: {
      enonce:
        "Tr = 160 h. Pannes 12 h, induits 8 h, formats 4 h. 1 224 000 bouteilles produites, 1 199 520 bonnes. Cadence du goulot : 10 000 b/h.",
      consigne: "Do, Tp, Tq et TRS, en %. Tolérance : ±0,05 point.",
      saisies: [
        saisieNombre("do", "Do (%)", trsExercice.do, 0.05, "Do = Tf / Tr. Tf retire les pannes, les induits et les formats.", `Do = ${formatPourcent(trsExercice.do)}.`),
        saisieNombre("tp", "Tp (%)", trsExercice.tp, 0.05, "Tp = Tn / Tf. Tn = production réalisée / cadence du goulot.", `Tp = ${formatPourcent(trsExercice.tp)}.`),
        saisieNombre("tq", "Tq (%)", trsExercice.tq, 0.05, "Tq = Tu / Tn. Tu = bouteilles bonnes / cadence du goulot.", `Tq = ${formatPourcent(trsExercice.tq)}.`),
        saisieNombre(
          "trs",
          "TRS (%)",
          trsExercice.trs,
          0.05,
          "Erreur type : la moyenne de Do, Tp et Tq vaut 91 %. Le TRS est leur produit, ou Tu / Tr.",
          `TRS = ${formatPourcent(trsExercice.trs)}.`,
        ),
      ],
    },
  },
  {
    id: "F8",
    nom: "Chiffrer le coût d'une panne",
    badge: "Gestionnaire des coûts",
    capacite: "Chiffrer une panne",
    indicateur: "Coût d'une défaillance",
    format: "complet",
    tour: 8,
    moment: "bilan",
    prerequis: ["F3"],
    prerequisConseilles: [],
    approfondissement: true,
    formule: "Coût d'une défaillance = direct + indirect.",
    termes:
      "Direct = main-d'œuvre + pièces. MO = (réparation active + remise en service) × nombre de techniciens × 40 €/h. Indirect = TA × 1 200 €/h + rebuts × 0,20 €.",
    piege: "Oublier l'indirect, ou calculer la main-d'œuvre sur tout le TA (attente comprise).",
    exemple: {
      donnees: "REM-M2, 1 spécialiste. TA = 0,5 + 0 + 3 + 0,5. Pièce P-REM-03 : 450 €. 100 rebuts.",
      etapes: [
        "TA = 4 h. MO = (3 + 0,5) × 1 × 40 = 140 €. Direct = 140 + 450 = 590 €.",
        "Arrêt = 4 × 1 200 = 4 800 €. Rebuts = 100 × 0,20 = 20 €. Indirect = 4 820 €.",
        "Total = 590 + 4 820 = 5 410 €.",
      ],
    },
    exercice: {
      enonce: "BOU-M1, 1 spécialiste. TA = 0,25 + 10 + 2 + 0,25. Pièce P-BOU-01 : 900 €. 200 rebuts à 0,20 €.",
      consigne: "Coût total de la défaillance, en euros. Tolérance : ±1 €. Ce n'est pas le champ du bilan.",
      messageCle:
        "Au bilan, le champ reste le coût d'arrêt : heures d'arrêt de ligne × 1 200 €/h, rebuts non compris. Ici tu vas plus loin.",
      saisies: [
        saisieNombre(
          "total",
          "Coût total de la défaillance (€)",
          coutExercice.total,
          1,
          "Erreurs types : 990 € si on oublie l'indirect. La MO sur tout le TA ferait 500 € : elle ne porte que sur la réparation active et la remise en service.",
          `Coût total = ${formatEuros(coutExercice.total)}.`,
        ),
      ],
    },
  },
];

export function formationParId(id: IdFormation): FormationN2 {
  const formation = FORMATIONS_N2.find((item) => item.id === id);
  if (!formation) throw new Error(id);
  return formation;
}

export function formationDuTour(tour: number): FormationN2 | null {
  return FORMATIONS_N2.find((item) => item.tour === tour) ?? null;
}

export function saisieFormation(id: IdFormation, saisieId: string): SaisieFormation {
  const saisie = formationParId(id).exercice.saisies.find((item) => item.id === saisieId);
  if (!saisie) throw new Error(`${id}:${saisieId}`);
  return saisie;
}

/**
 * Badge qui ouvre la saisie de ce champ au bilan.
 * F2 et F3 n'ont pas de champ au niveau 2. F8 ouvre le coût d'arrêt déjà présent.
 */
export function badgeRequisPourChamp(champId: string): IdFormation | null {
  if (champId.startsWith("ai-")) return "F4";
  if (champId.startsWith("ao-")) return "F5";
  if (champId === "aligne") return "F6";
  if (champId === "do" || champId === "tp" || champId === "tq" || champId === "trs") return "F7";
  if (champId === "cout-arret") return "F8";
  return null;
}

/** Familles de preuve au bilan. F2 (MTBF) et F3 (MTTR, MDT) restent des exercices de formation : ils n'ouvrent pas de champ. */
export const CLES_PREUVE = ["ai", "ao", "aligne", "trs", "cout"] as const;
export type ClePreuve = (typeof CLES_PREUVE)[number];

const BADGE_PREUVE: Record<ClePreuve, IdFormation> = {
  ai: "F4",
  ao: "F5",
  aligne: "F6",
  trs: "F7",
  cout: "F8",
};

export function badgeDePreuve(cle: ClePreuve): IdFormation {
  return BADGE_PREUVE[cle];
}

export function estClePreuve(id: string): id is ClePreuve {
  return (CLES_PREUVE as readonly string[]).includes(id);
}

/** Une preuve par famille : tous les Ai ensemble, tous les Ao ensemble, Do/Tp/Tq/TRS ensemble. */
export function clePreuveChamp(champId: string): ClePreuve | null {
  const badge = badgeRequisPourChamp(champId);
  if (!badge) return null;
  return CLES_PREUVE.find((cle) => BADGE_PREUVE[cle] === badge) ?? null;
}

/** Niveau affiché de 1 à 9. Un badge fait +1. Aucun effet sur l'enveloppe ni sur la note. */
export function niveauSalaireCosmetique(nombreBadges: number): number {
  const bornes = Math.max(0, Math.min(8, Math.floor(nombreBadges)));
  return 1 + bornes;
}

/** Forme prévue des deux colonnes, sans les ajouter à l'envoi. */
export function colonnesBadgesPrevu(badges: readonly IdFormation[]): ColonnesBadgesPrevu {
  return {
    badgesObtenus: badges.join(", "),
    nombreBadges: badges.length,
  };
}

export function etatFormationsInitial(): EtatFormations {
  return { badges: [], reportees: [], proposeesCeTour: [], tourSuivi: 0 };
}

export function synchroniserTour(etat: EtatFormations, tour: number): EtatFormations {
  if (etat.tourSuivi === tour) return etat;
  return { ...etat, tourSuivi: tour, proposeesCeTour: [] };
}

/**
 * Formation à ouvrir maintenant, ou null.
 * Sans report : une seule, celle du tour.
 * Avec report : d'abord la plus ancienne reportée, puis, dans le même tour,
 * la formation prévue si elle n'a pas encore été proposée. Elle garde son tour.
 * Une formation passée à nouveau passe en fin de file.
 */
export function formationAOuvrir(etat: EtatFormations, tour: number, moment: MomentFormation): IdFormation | null {
  const courant = synchroniserTour(etat, tour);
  const prevue = formationDuTour(tour);
  if (courant.proposeesCeTour.length > 0) {
    if (prevue && prevue.moment === moment && !aBadge(courant, prevue.id) && !courant.proposeesCeTour.includes(prevue.id)) {
      return prevue.id;
    }
    return null;
  }
  const reportee = courant.reportees.find((id) => !aBadge(courant, id) && formationParId(id).tour < tour);
  if (reportee && moment === "bilan") return reportee;
  if (prevue && prevue.moment === moment && !aBadge(courant, prevue.id) && !courant.reportees.includes(prevue.id)) {
    return prevue.id;
  }
  return null;
}

export function noterFormationProposee(etat: EtatFormations, id: IdFormation, tour: number): EtatFormations {
  const courant = synchroniserTour(etat, tour);
  if (courant.proposeesCeTour.includes(id)) return courant;
  return { ...courant, proposeesCeTour: [...courant.proposeesCeTour, id] };
}

/** Passer : pas de badge. La formation revient au prochain bilan, en fin de file si elle y était déjà. */
export function reporterFormation(etat: EtatFormations, id: IdFormation): EtatFormations {
  if (etat.badges.includes(id)) return etat;
  return { ...etat, reportees: [...etat.reportees.filter((autre) => autre !== id), id] };
}

export function obtenirBadge(etat: EtatFormations, id: IdFormation): EtatFormations {
  const reportees = etat.reportees.filter((autre) => autre !== id);
  if (etat.badges.includes(id)) return { ...etat, reportees };
  return { ...etat, reportees, badges: [...etat.badges, id] };
}

export function evaluerSaisieFormation(saisie: SaisieFormation, brut: string): ResultatSaisieFormation {
  if (typeof saisie.attendu === "string") {
    const texte = normaliserTexte(brut);
    const ok = texte.length > 0 && texte === normaliserTexte(saisie.attendu);
    return {
      ok,
      valeur: brut.trim() || null,
      indice: ok ? saisie.erreurType : indicePiege(saisie, texte) ?? saisie.erreurType,
      correction: saisie.correction,
    };
  }
  const valeur = parserNombre(brut);
  if (valeur === null) {
    return {
      ok: false,
      valeur: null,
      indice: `Saisis un nombre. La virgule et le point sont acceptés, l'unité est inutile. ${saisie.erreurType}`,
      correction: saisie.correction,
    };
  }
  const ok = saisie.bornes
    ? valeur >= saisie.bornes.min - 1e-9 && valeur <= saisie.bornes.max + 1e-9
    : Math.abs(valeur - saisie.attendu) <= saisie.tolerance + 1e-9;
  return {
    ok,
    valeur,
    indice: ok ? saisie.erreurType : indicePiege(saisie, valeur) ?? saisie.erreurType,
    correction: saisie.correction,
  };
}

/**
 * Sans le badge, le jeu inscrit la valeur.
 * Avec le badge, et tant que la preuve n'est pas faite, le champ redevient une saisie.
 * Preuve déjà faite : la GMAO inscrit la valeur.
 */
export function appliquerBadgesAuxChamps(
  champs: readonly ChampCalcul[],
  badges: readonly IdFormation[],
  preuvesFaites: readonly string[] = [],
): ChampCalcul[] {
  return champs.map((champ) => appliquerBadgeAuChamp(champ, badges, preuvesFaites));
}

/** Les champs du jeu et les champs GMAO auto ne sont pas des saisies à noter ici. */
export function champsPourJustesse(champs: readonly ChampCalcul[]): ChampCalcul[] {
  return champs.filter((champ) => !champ.rempliParLeJeu && !champ.gmaoAuto);
}

export function estIdFormation(id: string): id is IdFormation {
  return (IDS_FORMATIONS as readonly string[]).includes(id);
}

function appliquerBadgeAuChamp(champ: ChampCalcul, badges: readonly IdFormation[], preuvesFaites: readonly string[]): ChampCalcul {
  const requis = badgeRequisPourChamp(champ.id);
  const cle = clePreuveChamp(champ.id);
  if (!requis || !cle) {
    if (champ.rempliParLeJeu || champ.gmaoAuto) return champPreuve(champ);
    return { ...champ, rempliParLeJeu: false, gmaoAuto: false };
  }
  if (!badges.includes(requis)) return champJeu(champ);
  if (preuvesFaites.includes(cle) || champ.gmaoAuto) return champGmao(champ);
  if (champ.rempliParLeJeu) return champPreuve(champ);
  return { ...champ, rempliParLeJeu: false, gmaoAuto: false };
}

function champJeu(champ: ChampCalcul): ChampCalcul {
  return {
    ...champ,
    rempliParLeJeu: true,
    gmaoAuto: false,
    resolu: true,
    correctionAffichee: false,
    essais: 0,
    valeurSaisie: champ.attendu,
    dernierMessage: MENTION_REMPLI_PAR_LE_JEU,
  };
}

function champGmao(champ: ChampCalcul): ChampCalcul {
  return {
    ...champ,
    rempliParLeJeu: false,
    gmaoAuto: true,
    resolu: true,
    correctionAffichee: false,
    essais: 0,
    valeurSaisie: champ.attendu,
    dernierMessage: MENTION_PREUVE_GMAO,
  };
}

function champPreuve(champ: ChampCalcul): ChampCalcul {
  return {
    ...champ,
    rempliParLeJeu: false,
    gmaoAuto: false,
    resolu: false,
    correctionAffichee: false,
    essais: 0,
    valeurSaisie: null,
    dernierMessage: null,
  };
}

function indicePiege(saisie: SaisieFormation, valeur: number | string): string | null {
  const piege = saisie.pieges?.find((candidat) => memePiege(candidat.valeur, valeur));
  return piege?.message ?? null;
}

function memePiege(attendu: number | string, valeur: number | string): boolean {
  if (typeof attendu === "string" || typeof valeur === "string") {
    return normaliserTexte(String(attendu)) === normaliserTexte(String(valeur));
  }
  return Math.abs(attendu - valeur) <= 0.001 + 1e-9;
}

export function tentativeVierge(): TentativeFormation {
  return { essais: 0, resolu: false, correctionAffichee: false, message: null };
}

/** Première erreur : l'indice. Deuxième : la réponse, et la saisie est résolue. Juste : pas de correction. */
export function apresTentative(etat: TentativeFormation, resultat: ResultatSaisieFormation): TentativeFormation {
  if (resultat.ok) {
    return { essais: etat.essais, resolu: true, correctionAffichee: false, message: "Juste." };
  }
  const essais = etat.essais + 1;
  const correction = essais >= 2;
  return {
    essais,
    resolu: correction,
    correctionAffichee: correction,
    message: correction ? resultat.correction : resultat.indice,
  };
}

export function exerciceResolu(tentatives: Readonly<Record<string, TentativeFormation>>, saisies: readonly SaisieFormation[]): boolean {
  return saisies.every((saisie) => tentatives[saisie.id]?.resolu === true);
}

function aBadge(etat: EtatFormations, id: IdFormation): boolean {
  return etat.badges.includes(id);
}

function normaliserTexte(brut: string): string {
  return brut.trim().toLocaleLowerCase("fr").replace(/\s+/g, " ");
}
