import { EXPLICATION_ONGLETS, MESSAGE_TABLEUR_INVALIDE, MESSAGE_TABLEUR_VIDE, urlTableurUtilisable } from "../online/feuille";

/** Page sans connexion et sans lecture des scores. Le tableur s'ouvre dans le Drive du professeur. */
export function htmlProf(url: string, base = "/"): string {
  return `${bandeau(base)}<main class="page"><section class="carte">${corps(url)}</section></main>`;
}

function bandeau(base: string): string {
  const href = base.endsWith("/") ? base : `${base}/`;
  return `<header class="bandeau"><div class="bandeau-interne">
    <p class="kicker">Boissons des Calanques</p>
    <h1>Espace prof</h1>
    <p class="lien-retour"><a href="${esc(href)}">Retour au jeu</a></p>
  </div></header>`;
}

function corps(url: string): string {
  if (!url.trim()) {
    return `<h2>Scores</h2><p role="status">${esc(MESSAGE_TABLEUR_VIDE)}</p>`;
  }
  if (!urlTableurUtilisable(url)) {
    return `<h2>Scores</h2><p role="status">${esc(MESSAGE_TABLEUR_INVALIDE)}</p>`;
  }
  const href = url.trim();
  return `<h2>Scores</h2>
    <p>${esc(EXPLICATION_ONGLETS)}</p>
    <p><a class="bouton-tableur" href="${esc(href)}" target="_blank" rel="noopener noreferrer">Ouvrir le tableur des scores</a></p>`;
}

function esc(valeur: string): string {
  return valeur.replace(/[&<>"']/g, (caractere) => {
    const codes: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
    return codes[caractere] ?? caractere;
  });
}
