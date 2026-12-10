import { FORMATIONS_N2, niveauSalaireCosmetique, type EtatFormations, type IdFormation } from "../sim/formations-n2";

/** Carte du joueur. Le salaire affiché ne change ni l'enveloppe, ni la note. */
export function htmlCarte(pseudo: string, etat: EtatFormations): string {
  const niveau = niveauSalaireCosmetique(etat.badges.length);
  const largeur = ((niveau - 1) / 8) * 100;
  const badges = FORMATIONS_N2.map((formation) => ligneBadge(formation.id, etat)).join("");
  return `<div class="carte-fond"><div class="carte-panneau" role="dialog" aria-labelledby="titre-carte">
    <div class="carte-entete">
      <h2 id="titre-carte">Ma carte</h2>
      <button type="button" data-action="fermer-carte">Fermer</button>
    </div>
    <p class="carte-nom">${esc(pseudo || "Chef du service maintenance")}</p>
    <p class="carte-salaire">Salaire affiché : niveau ${niveau} sur 9</p>
    <div class="carte-jauge" aria-hidden="true"><i style="width:${largeur}%"></i></div>
    <p class="carte-note">Ce niveau ne sort d'aucun budget. Il ne change ni l'enveloppe de 15 000 €, ni la note.</p>
    <ul class="carte-badges">${badges}</ul>
  </div></div>`;
}

function ligneBadge(id: IdFormation, etat: EtatFormations): string {
  const formation = FORMATIONS_N2.find((item) => item.id === id);
  if (!formation) return "";
  const obtenu = etat.badges.includes(id);
  const revoir = obtenu
    ? `<button type="button" data-action="revoir-formation" data-formation="${id}">Revoir</button>`
    : "";
  return `<li class="carte-badge${obtenu ? " obtenu" : " verrouille"}">
    <p class="carte-badge-nom">${esc(formation.badge)}</p>
    <p>${esc(formation.nom)} · semaine ${formation.tour}</p>
    <p>Capacité : ${esc(formation.capacite)} — ${obtenu ? "acquise" : "à apprendre"}</p>
    <p>${obtenu ? "Badge obtenu" : "Badge verrouillé"}</p>
    ${revoir}
  </li>`;
}

function esc(valeur: string): string {
  return valeur.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] ?? c);
}
