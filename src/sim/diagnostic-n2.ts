import { graineDepuisTexte, suivant } from "./prng";
import { usine } from "./usine";

/**
 * Diagnostic sur symptômes, à partir de la semaine 4 du niveau 2.
 * Zéro heure si la famille et le mode sont justes du premier coup.
 * Dès la première erreur, +0,25 h plafonné pour la panne, ajouté seulement
 * à la détection : le TA et le MDT montent, le MTTR actif ne change pas.
 * Aucune pénalité de note.
 */
export const TOUR_DIAGNOSTIC = 4;
export const PENALITE_DIAGNOSTIC_H = 0.25;

export type FamilleDiagnostic = "mecanique" | "electrique";

export interface FicheDiagnostic {
  modeId: string;
  famille: FamilleDiagnostic;
  symptomes: string;
  /** Le bon mode est ajouté à part. Deux distracteurs, distincts du mode et entre eux. */
  distracteurs: readonly [string, string];
  /** Pourquoi la famille adverse ne convient pas. */
  indiceFamille: string;
  /** Pourquoi les distracteurs ne conviennent pas. */
  indiceMode: string;
}

export interface ChoixDiagnostic {
  id: string;
  texte: string;
}

export interface EtatDiagnostic {
  etape: "famille" | "mode" | "resolu";
  essaisFamille: number;
  essaisMode: number;
  /** Vrai dès la première erreur, famille ou mode. Plafonne le supplément à 0,25 h. */
  erreur: boolean;
  message: string | null;
}

export const DIAGNOSTICS: readonly FicheDiagnostic[] = [
  {
    modeId: "SOU-M1",
    famille: "electrique",
    symptomes: "Alarme pyromètre du four de préchauffe, chute de température de zone, préformes mal chauffées.",
    distracteurs: ["SOU-M2", "blocage mécanique carrousel souffleuse"],
    indiceFamille: "L'alarme du pyromètre et la chute de température viennent du four, pas d'un blocage mécanique.",
    indiceMode: "Les préformes sont mal chauffées : c'est le chauffage du four, pas l'air haute pression.",
  },
  {
    modeId: "SOU-M2",
    famille: "mecanique",
    symptomes: "Bouteilles mal formées au fond ou au col, chute de l'air 40 bar et sifflement.",
    distracteurs: ["SOU-M1", "REM-M2"],
    indiceFamille: "Le sifflement et la chute d'air 40 bar sont mécaniques : l'air fuit, le four n'est pas en alarme.",
    indiceMode: "Le fond et le col sont mal formés avec une chute d'air : ce n'est ni le chauffage ni une sonde de niveau.",
  },
  {
    modeId: "REM-M1",
    famille: "mecanique",
    symptomes: "Fuite visible de boisson sur le bec, bouteilles sous-remplies.",
    distracteurs: ["REM-M2", "REM-M3"],
    indiceFamille: "La boisson coule sur le bec : c'est une fuite mécanique, pas un défaut de mesure.",
    indiceMode: "La fuite est visible sur le bec. Une sonde dérive sans fuite, et le motoréducteur fait du bruit, pas une flaque.",
  },
  {
    modeId: "REM-M2",
    famille: "electrique",
    symptomes: "Niveaux hors tolérance sur une vanne, sans fuite externe visible.",
    distracteurs: ["REM-M1", "BOU-M2"],
    indiceFamille: "Aucun liquide à l'extérieur : le niveau est faux parce que la mesure électrique dérive.",
    indiceMode: "Pas de fuite visible, et les bouchons ne sont pas en cause. Le niveau annoncé par la vanne est faux.",
  },
  {
    modeId: "REM-M3",
    famille: "mecanique",
    symptomes: "Bruit anormal, grognement ou claquement, vibrations et échauffement du carter d'entraînement du carrousel.",
    distracteurs: ["REM-M2", "CON-M2"],
    indiceFamille: "Le carter d'entraînement chauffe et vibre : c'est la mécanique du carrousel, pas la sonde.",
    indiceMode: "Le bruit et la chaleur sont sur le carrousel de la remplisseuse, pas sur le tapis du convoyeur ni sur une sonde.",
  },
  {
    modeId: "BOU-M1",
    famille: "mecanique",
    symptomes: "Couple hors tolérance, bouchons mal serrés ou patinant, sans bourrage.",
    distracteurs: ["BOU-M2", "REM-M1"],
    indiceFamille: "Le couple de vissage est hors tolérance : c'est la tête mécanique, pas une mesure de niveau.",
    indiceMode: "Les bouchons patinent sans être coincés dans la goulotte, et il n'y a pas de fuite au bec.",
  },
  {
    modeId: "BOU-M2",
    famille: "mecanique",
    symptomes: "Arrêt automatique au détecteur de bourrage, bouchons coincés dans la goulotte.",
    distracteurs: ["BOU-M1", "CON-M1"],
    indiceFamille: "Les bouchons sont coincés dans la goulotte : le bourrage est mécanique.",
    indiceMode: "Le détecteur a vu un bourrage de bouchons. Ce n'est ni un couple de vissage, ni un défaut de variateur.",
  },
  {
    modeId: "ETI-M1",
    famille: "electrique",
    symptomes: "Arrêt automatique pour défaut machine, absence de top de détection d'étiquette ou décalage en rafale.",
    distracteurs: ["ETI-M2", "CON-M1"],
    indiceFamille: "L'automate s'arrête sur un défaut de détection : le top électrique manque.",
    indiceMode: "Les étiquettes ne sont pas plissées : le top de détection manque ou part en rafale. Ce n'est pas le convoyeur.",
  },
  {
    modeId: "ETI-M2",
    famille: "mecanique",
    symptomes: "Étiquettes plissées, mal plaquées ou décollées, sans alarme automate.",
    distracteurs: ["ETI-M1", "FAR-M2"],
    indiceFamille: "Pas d'alarme automate : les étiquettes sont mal plaquées par usure mécanique.",
    indiceMode: "Le film n'est pas en cause et l'automate ne sonne pas. C'est la pose de l'étiquette qui est mauvaise.",
  },
  {
    modeId: "FAR-M1",
    famille: "electrique",
    symptomes: "Alarme température basse du tunnel de rétraction, film insuffisamment rétracté.",
    distracteurs: ["FAR-M2", "SOU-M1"],
    indiceFamille: "L'alarme de température du tunnel est un défaut électrique de chauffe.",
    indiceMode: "Le tunnel est trop froid. La lame de coupe n'y est pour rien, et ce n'est pas le four des préformes.",
  },
  {
    modeId: "FAR-M2",
    famille: "mecanique",
    symptomes: "Film mal coupé, effiloché ou tiré, température du tunnel normale.",
    distracteurs: ["FAR-M1", "ETI-M2"],
    indiceFamille: "La température du tunnel est normale : le film est mal coupé, c'est mécanique.",
    indiceMode: "Le tunnel chauffe bien. Le film est effiloché à la coupe, ce ne sont pas les étiquettes.",
  },
  {
    modeId: "CON-M1",
    famille: "electrique",
    symptomes: "Arrêt automatique du convoyeur, code défaut variateur ou perte du bus d'entrées/sorties.",
    distracteurs: ["CON-M2", "BOU-M2"],
    indiceFamille: "Le variateur ou le bus tombe en défaut : c'est la commande électrique, pas la chaîne.",
    indiceMode: "L'automate affiche un code variateur ou une perte de bus. Le tapis n'a pas sauté un maillon, et les bouchons ne bourrent pas.",
  },
  {
    modeId: "CON-M2",
    famille: "mecanique",
    symptomes: "En ronde : à-coups du tapis, saut de maillon, allongement au-delà du seuil.",
    distracteurs: ["CON-M1", "REM-M3"],
    indiceFamille: "Le tapis donne des à-coups et un maillon saute : la chaîne est usée, sans code variateur.",
    indiceMode: "L'allongement est sur le convoyeur. Ce n'est ni un défaut de variateur, ni le carter du carrousel de remplissage.",
  },
];

const PAR_MODE = new Map(DIAGNOSTICS.map((fiche) => [fiche.modeId, fiche]));

export function ficheDiagnostic(modeId: string): FicheDiagnostic {
  const fiche = PAR_MODE.get(modeId);
  if (!fiche) throw new Error(`Diagnostic inconnu : ${modeId}`);
  return fiche;
}

export function diagnosticActif(tour: number, modeId: string): boolean {
  return tour >= TOUR_DIAGNOSTIC && PAR_MODE.has(modeId);
}

export function etatDiagnosticInitial(): EtatDiagnostic {
  return { etape: "famille", essaisFamille: 0, essaisMode: 0, erreur: false, message: null };
}

export function libelleFamille(famille: FamilleDiagnostic): string {
  return famille === "electrique" ? "Électricité" : "Mécanique";
}

/** Désignation du mode, ou le texte du distracteur libre. Le code de mode n'est pas affiché. */
export function texteChoixDiagnostic(id: string): string {
  const mode = usine.equipements.flatMap((eq) => eq.modes).find((item) => item.id_mode === id);
  if (mode) return mode.designation;
  return id.charAt(0).toUpperCase() + id.slice(1);
}

export function designationMode(modeId: string): string {
  return texteChoixDiagnostic(modeId);
}

/**
 * Bon mode + deux distracteurs, ordre mélangé sans toucher au générateur de la partie.
 * La clé (graine, mode, heure) rend l'ordre stable d'un rechargement à l'autre.
 */
export function choixDiagnostic(modeId: string, cle: string): ChoixDiagnostic[] {
  const fiche = ficheDiagnostic(modeId);
  const ids = melanger([modeId, fiche.distracteurs[0], fiche.distracteurs[1]], cle);
  return ids.map((id) => ({ id, texte: texteChoixDiagnostic(id) }));
}

export function cleMelangeDiagnostic(seedLabel: string, modeId: string, heure: number): string {
  return `${seedLabel}:${modeId}:${heure}`;
}

/** 0 h si aucune erreur, 0,25 h dès la première, sans jamais additionner une deuxième fois. */
export function supplementDiagnostic(diagnostic: Pick<EtatDiagnostic, "erreur"> | null | undefined): number {
  return diagnostic?.erreur ? PENALITE_DIAGNOSTIC_H : 0;
}

function melanger<T>(items: readonly T[], cle: string): T[] {
  const copie = [...items];
  let state = graineDepuisTexte(cle);
  for (let i = copie.length - 1; i > 0; i--) {
    const tirage = suivant(state);
    state = tirage.state;
    const j = Math.floor(tirage.value * (i + 1));
    const courant = copie[i];
    copie[i] = copie[j] as T;
    copie[j] = courant as T;
  }
  return copie;
}
