/**
 * Fichier de configuration des scores.
 * Mode d'emploi : docs/google-sheets.md
 *
 * Les deux adresses restent vides tant que le professeur ne les a pas collées.
 * Le tableur reste privé dans son Drive. L'adresse /exec ajoute une ligne,
 * elle ne permet pas de lire les scores.
 */

/** Ligne à modifier : URL de l'application web, celle qui se termine par /exec. */
export const URL_ENVOI_SCORES = "";

/** Ligne à modifier : URL du tableur, celle de docs.google.com/spreadsheets. */
export const URL_TABLEUR_SCORES = "";

/** Identique au champ version de package.json. Texte court envoyé avec chaque score. */
export const VERSION_JEU = "0.1.0";
