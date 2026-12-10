import { URL_ENVOI_SCORES } from "./config";
import type { ClientResultats, ErreurEnvoi, ResultatDepot } from "./envoi";
import { ligneSql, type LigneResultat } from "./ligne";

/** Le score reste dans le navigateur. Le bouton « Exporter le CSV » reste là. */
export const MESSAGE_SANS_ADRESSE =
  "Le score reste sur cet ordinateur. L'envoi vers le tableur n'est pas configuré. Tu peux l'exporter en CSV.";

export const MESSAGE_ECHEC_ENVOI =
  "Le score n'a pas pu être envoyé. Il reste sur cet ordinateur, et le jeu réessaiera plus tard. Tu peux aussi l'exporter en CSV.";

export const MESSAGE_SCORE_ENVOYE = "Score envoyé au prof";

export const MESSAGE_LIGNE_REFUSEE =
  "Score non envoyé : la ligne a été refusée. Tu peux l'exporter en CSV.";

/** Affiché sur la page prof quand URL_TABLEUR_SCORES est vide. La ligne 14 est celle de src/online/config.ts. */
export const MESSAGE_TABLEUR_VIDE =
  "L'adresse du tableur n'est pas renseignée. Ouvre le fichier src/online/config.ts, à la ligne 14, et colle l'adresse du tableur entre les guillemets de URL_TABLEUR_SCORES. Le pas à pas est dans docs/google-sheets.md.";

export const MESSAGE_TABLEUR_INVALIDE =
  "L'adresse du tableur ne convient pas. Elle doit commencer par https://docs.google.com/spreadsheets/. Vérifie la ligne 14 de src/online/config.ts.";

export const EXPLICATION_ONGLETS =
  "L'onglet Scores liste toutes les tentatives. L'onglet Meilleur score donne la note : la meilleure des deux premières tentatives, pour chaque élève et chaque niveau. Seul le compte Google du professeur peut ouvrir le tableur.";

/** JSON text/plain : exactement les champs envoyés aujourd'hui, sans la date ni la tentative. */
export function corpsEnvoi(ligne: LigneResultat): string {
  return JSON.stringify(ligneSql(ligne));
}

/** Adresse /exec utilisable. Une adresse vide ou autre chose ne part pas. */
export function urlEnvoiUtilisable(url: string): boolean {
  try {
    const lu = new URL(url.trim());
    return lu.protocol === "https:" && lu.pathname.endsWith("/exec");
  } catch {
    return false;
  }
}

/** Adresse du tableur, ouverte seulement par le compte Google du professeur. */
export function urlTableurUtilisable(url: string): boolean {
  try {
    const lu = new URL(url.trim());
    return lu.protocol === "https:" && lu.hostname === "docs.google.com" && lu.pathname.includes("/spreadsheets/");
  } catch {
    return false;
  }
}

export interface RequeteEnvoi {
  url: string;
  method: "POST";
  mode: "no-cors";
  headers: { "Content-Type": "text/plain" };
  body: string;
  keepalive: true;
}

/**
 * Requête simple, sans preflight CORS. mode no-cors : la réponse est opaque,
 * le jeu ne la lit pas. null si l'adresse est vide ou ne se termine pas par /exec.
 */
export function requeteEnvoi(url: string, ligne: LigneResultat): RequeteEnvoi | null {
  if (!urlEnvoiUtilisable(url)) return null;
  return {
    url: url.trim(),
    method: "POST",
    mode: "no-cors",
    headers: { "Content-Type": "text/plain" },
    body: corpsEnvoi(ligne),
    keepalive: true,
  };
}

export function messageApresEnvoi(statut: ResultatDepot, url: string): string {
  if (statut === "refuse") return MESSAGE_LIGNE_REFUSEE;
  if (statut === "envoye") return MESSAGE_SCORE_ENVOYE;
  if (!urlEnvoiUtilisable(url)) return MESSAGE_SANS_ADRESSE;
  return MESSAGE_ECHEC_ENVOI;
}

/**
 * Envoie la ligne sans lire la réponse. Une adresse vide ne déclenche pas fetch :
 * la file locale garde le score. Une erreur réseau aussi.
 */
async function reseauNavigateur(adresse: string, init: RequestInit): Promise<void> {
  await fetch(adresse, init);
}

export function clientFeuille(
  url = URL_ENVOI_SCORES,
  reseau: (adresse: string, init: RequestInit) => Promise<unknown> = reseauNavigateur,
): ClientResultats {
  return {
    async inserer(ligne: LigneResultat): Promise<ErreurEnvoi | null> {
      const requete = requeteEnvoi(url, ligne);
      if (!requete) return { code: "sans_url", message: "adresse vide" };
      try {
        await reseau(requete.url, {
          method: requete.method,
          mode: requete.mode,
          headers: requete.headers,
          body: requete.body,
          keepalive: requete.keepalive,
        });
        return null;
      } catch (incident) {
        return { message: incident instanceof Error ? incident.message : "réseau" };
      }
    },
  };
}
