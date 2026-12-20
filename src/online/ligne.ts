import { VERSION_JEU } from "./config";
import type { DetailPoints } from "./detail-points";
import { badgesEnvoiValides } from "./en-tetes-scores";
import { normaliserPseudo, pseudoValide } from "./pseudo";

/** Ce que le jeu connaît à la fin de la partie. Le module ne recalcule rien. */
export interface LigneResultat {
  id: string;
  pseudo: string;
  seed: string;
  niveau: number;
  score: number;
  ao: number;
  etoiles: number;
  pctCalculsJustes: number;
  versionJeu: string;
  /** Codes F1 à F11, Consignateur ou Pilote, séparés par « , ». Vide au niveau 1. */
  badgesObtenus: string;
  /** 0 à 8. 0 au niveau 1. */
  nbBadges: number;
  /** null : colonne vide, le niveau ne l'utilise pas. */
  detail: DetailPoints;
  /** Nombre d'oublis / erreurs de consignation. Vide hors niveau 3. */
  oublisConsignation: number | "";
  /** « oui » / « non » au niveau 3. Vide hors niveau 3. */
  ruptureCritique: "" | "oui" | "non";
  /** « oui » / « non » au niveau 3. Vide hors niveau 3. */
  oVibAchete: "" | "oui" | "non";
}

/** Colonnes envoyées. created_at reste vide : le serveur met l'heure. */
export interface LigneSql {
  id: string;
  pseudo: string;
  seed: string;
  niveau: number;
  score: number;
  ao: number;
  etoiles: number;
  pct_calculs_justes: number;
  version_jeu: string;
  badges_obtenus: string;
  nb_badges: number;
  points_ao: number | null;
  points_cout: number | null;
  points_trs: number | null;
  points_calculs: number | null;
  points_bons: number | null;
  points_depassement: number | null;
  points_justesse: number | null;
  note_sur_20: number | null;
  trs_pct: number | null;
  cout_global: number | null;
  cout_reference: number | null;
  oublis_consignation: number | "";
  rupture_critique: "" | "oui" | "non";
  o_vib_achete: "" | "oui" | "non";
}

const UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function ligneSql(ligne: LigneResultat): LigneSql {
  return {
    id: ligne.id,
    pseudo: ligne.pseudo,
    seed: ligne.seed,
    niveau: ligne.niveau,
    score: ligne.score,
    ao: ligne.ao,
    etoiles: ligne.etoiles,
    pct_calculs_justes: ligne.pctCalculsJustes,
    version_jeu: ligne.versionJeu,
    badges_obtenus: ligne.badgesObtenus,
    nb_badges: ligne.nbBadges,
    points_ao: ligne.detail.pointsAo,
    points_cout: ligne.detail.pointsCout,
    points_trs: ligne.detail.pointsTrs,
    points_calculs: ligne.detail.pointsCalculs,
    points_bons: ligne.detail.pointsBons,
    points_depassement: ligne.detail.pointsDepassement,
    points_justesse: ligne.detail.pointsJustesse,
    note_sur_20: ligne.detail.note20,
    trs_pct: ligne.detail.trsPct,
    cout_global: ligne.detail.coutGlobal,
    cout_reference: ligne.detail.coutReference,
    oublis_consignation: ligne.oublisConsignation,
    rupture_critique: ligne.ruptureCritique,
    o_vib_achete: ligne.oVibAchete,
  };
}

export function ligneValide(ligne: LigneResultat): boolean {
  return (
    UUID.test(ligne.id) &&
    pseudoValide(ligne.pseudo) &&
    ligne.pseudo === normaliserPseudo(ligne.pseudo) &&
    seedValide(ligne.seed) &&
    Number.isInteger(ligne.niveau) &&
    ligne.niveau >= 1 &&
    ligne.niveau <= 6 &&
    dansBorne(ligne.score) &&
    dansBorne(ligne.ao) &&
    Number.isInteger(ligne.etoiles) &&
    ligne.etoiles >= 0 &&
    ligne.etoiles <= 3 &&
    dansBorne(ligne.pctCalculsJustes) &&
    /^[0-9A-Za-z.+_-]{1,32}$/.test(ligne.versionJeu) &&
    badgesEnvoiValides(ligne.badgesObtenus, ligne.nbBadges) &&
    detailValide(ligne.detail) &&
    colonnesN3Valides(ligne)
  );
}

function colonnesN3Valides(ligne: LigneResultat): boolean {
  const oublisOk =
    ligne.oublisConsignation === "" ||
    (Number.isInteger(ligne.oublisConsignation) && ligne.oublisConsignation >= 0 && ligne.oublisConsignation <= 999);
  const ouiNon = (valeur: string) => valeur === "" || valeur === "oui" || valeur === "non";
  return oublisOk && ouiNon(ligne.ruptureCritique) && ouiNon(ligne.oVibAchete);
}

const PLAFOND_POINTS = 100;
const PLAFOND_NOTE = 20;
const PLAFOND_PCT = 100;
const PLAFOND_EUROS = 1e12;

function detailValide(detail: DetailPoints | undefined): boolean {
  if (!detail) return false;
  return (
    nombreOptionnel(detail.pointsAo, PLAFOND_POINTS) &&
    nombreOptionnel(detail.pointsCout, PLAFOND_POINTS) &&
    nombreOptionnel(detail.pointsTrs, PLAFOND_POINTS) &&
    nombreOptionnel(detail.pointsCalculs, PLAFOND_POINTS) &&
    nombreOptionnel(detail.pointsBons, PLAFOND_POINTS) &&
    nombreOptionnel(detail.pointsDepassement, PLAFOND_POINTS) &&
    nombreOptionnel(detail.pointsJustesse, PLAFOND_POINTS) &&
    nombreOptionnel(detail.note20, PLAFOND_NOTE) &&
    nombreOptionnel(detail.trsPct, PLAFOND_PCT) &&
    nombreOptionnel(detail.coutGlobal, PLAFOND_EUROS) &&
    nombreOptionnel(detail.coutReference, PLAFOND_EUROS)
  );
}

function nombreOptionnel(n: number | null, plafond: number): boolean {
  if (n === null) return true;
  if (typeof n !== "number" || !Number.isFinite(n)) return false;
  if (n < 0 && n >= -1e-6) return true;
  return n >= 0 && n <= plafond + 1e-6;
}

export function nombreEnvoi(n: number): number | null {
  if (!Number.isFinite(n)) return null;
  if (n < 0 && n >= -1e-6) return 0;
  if (n > 100 && n <= 100 + 1e-6) return 100;
  if (n < 0 || n > 100) return null;
  return n;
}

export function versionCourante(): string {
  return VERSION_JEU;
}

function dansBorne(n: number): boolean {
  return nombreEnvoi(n) === n;
}

function seedValide(seed: string): boolean {
  return seed.length >= 1 && seed.length <= 80 && seed === seed.trim() && !/[\u0000-\u001F\u007F]/.test(seed);
}
