/**
 * Fichier de configuration des scores.
 * Mode d'emploi : docs/google-sheets.md
 *
 * L'adresse /exec reçoit les scores. L'adresse du tableur ouvre la page prof.
 * Le tableur reste privé dans son Drive. L'adresse /exec ajoute une ligne,
 * elle ne permet pas de lire les scores.
 */

/** Ligne à modifier : URL de l'application web, celle qui se termine par /exec. */
export const URL_ENVOI_SCORES = "https://script.google.com/macros/s/AKfycbyxixAzx7CpbNeqEBlyXVQml8Xyn0gvfKby-eMwOysDNVxRsfsIa7Fc11ISImWyyRX-1Q/exec";

/** Ligne à modifier : URL du tableur, celle de docs.google.com/spreadsheets. */
export const URL_TABLEUR_SCORES = "https://docs.google.com/spreadsheets/d/15gbw2vQimdQTkhrdnzgXaLxhTNJmejblrjER7XGwOQM/edit";

/** Identique au champ version de package.json. Texte court envoyé avec chaque score. */
export const VERSION_JEU = "0.1.0";
