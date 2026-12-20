/** Titres d'avant les badges. Le script les reconnaît et ajoute les deux colonnes à la fin. */
export const ENTETES_SCORES_ANCIENS = [
  "Date",
  "Prénom",
  "Niveau",
  "Version du jeu",
  "Tentative",
  "Score",
  "Étoiles",
  "Ao",
  "Graine",
  "% calculs justes",
  "Identifiant",
] as const;

export const ENTETES_MEILLEUR_ANCIENS = [
  "Prénom",
  "Niveau",
  "Score",
  "Tentative retenue",
  "Étoiles",
  "Ao",
  "Date",
  "Graine",
  "% calculs justes",
  "Version du jeu",
  "Identifiant",
  "Tentatives reçues",
] as const;

export const COLONNES_BADGES = ["Badges obtenus", "Nombre de badges"] as const;

export const ENTETES_SCORES_BADGES = [...ENTETES_SCORES_ANCIENS, ...COLONNES_BADGES] as const;
export const ENTETES_MEILLEUR_BADGES = [...ENTETES_MEILLEUR_ANCIENS, ...COLONNES_BADGES] as const;

export const COLONNES_DETAIL = [
  "Points Ao",
  "Points coût",
  "Points TRS",
  "Points calculs",
  "Points bons de commande",
  "Points dépassement",
  "Points justesse",
  "Note /20",
  "TRS %",
  "Coût global (€)",
  "Coût de référence (€)",
] as const;

/** Titres d'avant les colonnes N3. Le script les reconnaît et ajoute les trois colonnes à la fin. */
export const ENTETES_SCORES_DETAIL = [...ENTETES_SCORES_BADGES, ...COLONNES_DETAIL] as const;
export const ENTETES_MEILLEUR_DETAIL = [...ENTETES_MEILLEUR_BADGES, ...COLONNES_DETAIL] as const;

export const COLONNES_N3 = ["Oublis consignation", "Rupture critique", "O-VIB acheté"] as const;

export const ENTETES_SCORES = [...ENTETES_SCORES_DETAIL, ...COLONNES_N3];
export const ENTETES_MEILLEUR = [...ENTETES_MEILLEUR_DETAIL, ...COLONNES_N3];

export type DecisionEnTetes =
  | { action: "ecrire" }
  | { action: "ok" }
  | { action: "ajouter"; depuis: number; colonnes: readonly string[] }
  | { action: "refuser" };

/**
 * Compare la première ligne lue à la liste attendue.
 * Une ligne vide est à écrire. Les anciens titres reçoivent les colonnes manquantes à la fin.
 * Le reste est refusé : on ne réécrit pas une ligne déjà remplie.
 */
export function comparerEnTetes(
  presents: readonly unknown[],
  attendus: readonly string[],
  historiques: readonly (readonly string[])[],
): DecisionEnTetes {
  const lus: string[] = [];
  for (const cellule of presents) lus.push(cellule == null ? "" : String(cellule));
  while (lus.length > 0 && lus[lus.length - 1] === "") lus.pop();
  if (lus.length === 0) return { action: "ecrire" };
  if (listesEgales(lus, attendus)) return { action: "ok" };
  for (const ancien of historiques) {
    if (listesEgales(lus, ancien) && estPrefixe(ancien, attendus)) {
      return { action: "ajouter", depuis: ancien.length, colonnes: attendus.slice(ancien.length) };
    }
  }
  return { action: "refuser" };
}

export function badgesEnvoiValides(texte: string, nb: number): boolean {
  if (!Number.isInteger(nb) || nb < 0 || nb > 8) return false;
  if (texte === "") return nb === 0;
  if (!/^(F([1-9]|1[01])|Consignateur|Pilote)(, (F([1-9]|1[01])|Consignateur|Pilote))*$/.test(texte)) return false;
  const ids = texte.split(", ");
  if (new Set(ids).size !== ids.length) return false;
  return ids.length === nb;
}

function listesEgales(a: readonly string[], b: readonly string[]): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i += 1) if (a[i] !== b[i]) return false;
  return true;
}

function estPrefixe(court: readonly string[], long: readonly string[]): boolean {
  if (court.length >= long.length) return false;
  for (let i = 0; i < court.length; i += 1) if (court[i] !== long[i]) return false;
  return true;
}
