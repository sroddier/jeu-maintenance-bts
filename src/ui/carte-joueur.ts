import {
  FICHES_TECHNICIENS,
  competencesInitiales,
  nomTechnicien,
  plafondJauge,
  pointsJauge,
  type EtatCompetences,
} from "../sim/competences-n2";
import { FORMATIONS_N2, niveauSalaireCosmetique, type EtatFormations, type IdFormation } from "../sim/formations-n2";

/** Carte du joueur. Les jauges et le salaire ne changent ni l'enveloppe, ni la note. */
export function htmlCarte(
  pseudo: string,
  etat: EtatFormations,
  competences: EtatCompetences = competencesInitiales(),
  debloques: readonly string[] = [],
): string {
  const niveau = niveauSalaireCosmetique(etat.badges.length);
  const largeurSalaire = ((niveau - 1) / 8) * 100;
  const badges = FORMATIONS_N2.map((formation) => ligneBadge(formation.id, etat)).join("");
  const fiches = FICHES_TECHNICIENS.map((fiche) => ligneTechnicien(fiche, debloques)).join("");
  return `<div class="carte-fond"><div class="carte-panneau" role="dialog" aria-labelledby="titre-carte">
    <div class="carte-entete">
      <h2 id="titre-carte">Ma carte</h2>
      <button type="button" data-action="fermer-carte">Fermer</button>
    </div>
    <p class="carte-nom">${esc(pseudo || "Chef du service maintenance")}</p>
    <p class="carte-salaire">Salaire affiché : niveau ${niveau} sur 9</p>
    <div class="carte-jauge" aria-hidden="true"><i style="width:${largeurSalaire}%"></i></div>
    <div class="carte-jauges">
      ${jauge("Mécanique", "meca", pointsJauge("mecanique", competences, debloques), plafondJauge("mecanique"))}
      ${jauge("Électricité", "elec", pointsJauge("electrique", competences, debloques), plafondJauge("electrique"))}
    </div>
    <p class="carte-note">Ces jauges comptent les diagnostics justes, les quêtes d'outils et les mini-défis. Elles ne changent ni l'enveloppe de 15 000 €, ni la note.</p>
    <h3>Équipe</h3>
    <ul class="carte-equipe">${fiches}</ul>
    <ul class="carte-badges">${badges}</ul>
  </div></div>`;
}

function jauge(titre: string, classe: string, points: number, plafond: number): string {
  const largeur = plafond <= 0 ? 0 : Math.min(100, (points / plafond) * 100);
  return `<p class="carte-jauge-titre">${titre} · ${points} ${points === 1 ? "réussite" : "réussites"}</p>
    <div class="carte-jauge ${classe}" role="meter" aria-label="${titre}" aria-valuenow="${points}" aria-valuemax="${plafond}"><i style="width:${largeur}%"></i></div>`;
}

function ligneTechnicien(fiche: (typeof FICHES_TECHNICIENS)[number], debloques: readonly string[]): string {
  const outils = fiche.outils
    .map((id) => `${id}${debloques.includes(id) ? " maîtrisé" : ""}`)
    .join(", ");
  const domaine = fiche.specialite === "electrique" ? "Électricité" : "Mécanique";
  return `<li class="fiche-tech">
    <p class="carte-badge-nom">${esc(nomTechnicien(fiche))}</p>
    <p>Spécialité : ${domaine}. Mécanique ${fiche.niveauMeca}/3 · Électricité ${fiche.niveauElec}/3.</p>
    <p>Habilitation : ${esc(fiche.habilitation)}.</p>
    <p>${esc(fiche.pointsForts)}</p>
    <p>Outils : ${esc(outils)}.</p>
  </li>`;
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
