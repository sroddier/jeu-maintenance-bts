import type { EtatConsignation } from "../sim/consignation-n3";
import { FORMATIONS_N3, type IdFormationN3 } from "../sim/formations-n3";
import { TECHNICIENS_N3 } from "../sim/niveau3-regles";

/** Carte du joueur au niveau 3 : jauge Sécurité, badge Consignateur, formations F9–F11. */
export function htmlCarteN3(
  pseudo: string,
  consignation: EtatConsignation,
  formationsFaites: readonly IdFormationN3[],
  badgePilote: boolean,
): string {
  const largeur = Math.max(0, Math.min(100, consignation.jaugeSecurite));
  const consignateur = consignation.badgeConsignateur
    ? `<li class="carte-badge obtenu"><p class="carte-badge-nom">Consignateur</p><p>5 consignations justes, sans oubli ni erreur d'ordre.</p></li>`
    : `<li class="carte-badge verrouille"><p class="carte-badge-nom">Consignateur</p><p>${consignation.justesSansErreur} / 5 consignations justes d'affilée.</p></li>`;
  const pilote = badgePilote
    ? `<li class="carte-badge obtenu"><p class="carte-badge-nom">Pilote</p><p>Niveau 3 réussi : aucune rupture critique non excusée.</p></li>`
    : `<li class="carte-badge verrouille"><p class="carte-badge-nom">Pilote</p><p>À obtenir en fin de partie, sans rupture critique non excusée.</p></li>`;
  const formations = FORMATIONS_N3.map((formation) => {
    const obtenu = formationsFaites.includes(formation.id);
    const revoir = obtenu
      ? `<button type="button" data-action="revoir-formation-n3" data-formation="${formation.id}">Revoir</button>`
      : "";
    return `<li class="carte-badge${obtenu ? " obtenu" : " verrouille"}">
      <p class="carte-badge-nom">${esc(formation.id)} · ${esc(formation.nom)}</p>
      <p>Semaine ${formation.tour} · ${obtenu ? "faite" : "à faire"}</p>
      ${revoir}
    </li>`;
  }).join("");
  const equipe = TECHNICIENS_N3.map((tech) => {
    const role = tech.id === "sofia" ? "référente consignation" : "mécanicien";
    return `<li class="fiche-tech"><p class="carte-badge-nom">${esc(tech.prenom)}</p><p>${role}</p></li>`;
  }).join("");
  return `<div class="carte-fond"><div class="carte-panneau" role="dialog" aria-labelledby="titre-carte-n3">
    <div class="carte-entete">
      <h2 id="titre-carte-n3">Ma carte</h2>
      <button type="button" data-action="fermer-carte">Fermer</button>
    </div>
    <p class="carte-nom">${esc(pseudo || "Chef du service maintenance")}</p>
    <p class="carte-jauge-titre">Sécurité · ${consignation.jaugeSecurite} / 100</p>
    <div class="carte-jauge securite" role="meter" aria-label="Sécurité" aria-valuenow="${consignation.jaugeSecurite}" aria-valuemin="0" aria-valuemax="100"><i style="width:${largeur}%"></i></div>
    <p class="carte-note">Malus cumulé ${consignation.malusCumule} pt, plafonné à 15. Oubli ou mauvais type : −5. Erreur d'ordre : −2. La jauge ne change pas l'enveloppe.</p>
    <h3>Équipe</h3>
    <ul class="carte-equipe">${equipe}</ul>
    <ul class="carte-badges">${consignateur}${pilote}${formations}</ul>
  </div></div>`;
}

function esc(valeur: string): string {
  return valeur.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] ?? c);
}
