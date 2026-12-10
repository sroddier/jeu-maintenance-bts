import {
  apresTentative,
  evaluerSaisieFormation,
  exerciceResolu,
  formationAOuvrir,
  formationParId,
  niveauSalaireCosmetique,
  noterFormationProposee,
  obtenirBadge,
  reporterFormation,
  tentativeVierge,
  etatFormationsInitial,
  type EtatFormations,
  type FormationN2,
  type IdFormation,
  type MomentFormation,
  type TentativeFormation,
} from "../sim/formations-n2";

/**
 * Écran de formation. L'état reste dans la page : la sauvegarde des badges
 * et leur remise à zéro au rechargement sont pour la PR 2.
 * Une nouvelle partie dans la même page repart de zéro.
 */

type Etape = "formule" | "exemple" | "exercice" | "badge";

interface ChampSession extends TentativeFormation {
  brut: string;
}

interface SessionFormation {
  id: IdFormation;
  etape: Etape;
  etapesVues: number;
  champs: Record<string, ChampSession>;
}

let etat: EtatFormations = etatFormationsInitial();
let session: SessionFormation | null = null;
let annonce = "";

export function reinitialiserFormationsUi(): void {
  etat = etatFormationsInitial();
  session = null;
  annonce = "";
}

export function annonceFormation(): string {
  return annonce;
}

/** Ouvre la formation due, s'il y en a une. Vrai tant qu'un écran de formation est affiché. */
export function preparerFormation(tour: number, phase: string): boolean {
  if (phase !== "goulot" && phase !== "bilan") return false;
  if (session) return true;
  const moment: MomentFormation = phase === "goulot" ? "avant-goulot" : "bilan";
  const id = formationAOuvrir(etat, tour, moment);
  if (!id) return false;
  session = ouvrirSession(id);
  return true;
}

export function htmlFormation(tour: number): string {
  if (!session) return "";
  const formation = formationParId(session.id);
  const temps = tempsHtml(session.etape);
  const rappel = formation.format === "rappel" ? `<p class="formation-rappel">Rappel du niveau 1. Tu as déjà vu cet indicateur sur la remplisseuse. Format court.</p>` : "";
  const approfondissement = formation.approfondissement
    ? `<p class="alerte">Approfondissement. Au bilan, le champ reste le coût d'arrêt : heures d'arrêt de ligne × 1 200 €/h, rebuts non compris.</p>`
    : "";
  const report = annonce ? `<p class="alerte">${esc(annonce)}</p>` : "";
  return `<section class="carte formation" aria-labelledby="titre-formation">
    ${report}
    <p class="formation-kicker">Semaine ${tour} · formation ${formation.id}</p>
    ${temps}
    <h2 id="titre-formation">${esc(formation.nom)}</h2>
    <p class="formation-badge-nom">Badge : ${esc(formation.badge)}</p>
    ${rappel}
    ${approfondissement}
    ${corps(formation)}
  </section>`;
}

export function clicFormation(action: string, tour: number): boolean {
  if (!session) return false;
  if (action === "formation-suite") {
    annonce = "";
    avancer();
    return true;
  }
  if (action === "formation-passer") {
    const id = session.id;
    etat = reporterFormation(etat, id);
    etat = noterFormationProposee(etat, id, tour);
    session = null;
    annonce = "Formation reportée au prochain bilan. Elle ne compte pas dans la note.";
    return true;
  }
  if (action === "formation-continuer") {
    const id = session.id;
    etat = obtenirBadge(etat, id);
    etat = noterFormationProposee(etat, id, tour);
    session = null;
    annonce = "";
    return true;
  }
  return false;
}

export function soumettreFormation(data: FormData, tour: number): void {
  if (!session || session.etape !== "exercice") return;
  annonce = "";
  const formation = formationParId(session.id);
  for (const saisie of formation.exercice.saisies) {
    const champ = session.champs[saisie.id];
    if (!champ || champ.resolu) continue;
    const brut = String(data.get(saisie.id) ?? "");
    champ.brut = brut;
    const suivant = apresTentative(champ, evaluerSaisieFormation(saisie, brut));
    champ.essais = suivant.essais;
    champ.resolu = suivant.resolu;
    champ.correctionAffichee = suivant.correctionAffichee;
    champ.message = suivant.message;
  }
  if (exerciceResolu(session.champs, formation.exercice.saisies)) {
    etat = obtenirBadge(etat, session.id);
    etat = noterFormationProposee(etat, session.id, tour);
    session.etape = "badge";
  }
}

function ouvrirSession(id: IdFormation): SessionFormation {
  const champs: Record<string, ChampSession> = {};
  for (const saisie of formationParId(id).exercice.saisies) {
    champs[saisie.id] = { ...tentativeVierge(), brut: "" };
  }
  return { id, etape: "formule", etapesVues: 0, champs };
}

function avancer(): void {
  if (!session) return;
  const formation = formationParId(session.id);
  if (session.etape === "formule") {
    session.etape = "exemple";
    return;
  }
  if (session.etape === "exemple") {
    if (session.etapesVues < formation.exemple.etapes.length) session.etapesVues += 1;
    else session.etape = "exercice";
  }
}

function corps(formation: FormationN2): string {
  if (!session) return "";
  if (session.etape === "formule") return formuleHtml(formation);
  if (session.etape === "exemple") return exempleHtml(formation);
  if (session.etape === "exercice") return exerciceHtml(formation);
  return badgeHtml(formation);
}

function formuleHtml(formation: FormationN2): string {
  const encart = formation.encart ? `<p class="alerte">${esc(formation.encart)}</p>` : "";
  return `<p>${esc(formation.formule)}</p>
    <p>${esc(formation.termes)}</p>
    <p class="formation-piege">${esc(formation.piege)}</p>
    ${encart}
    <div class="actions">
      <button type="button" data-action="formation-suite">Voir l'exemple</button>
      ${boutonPasser()}
    </div>`;
}

function exempleHtml(formation: FormationN2): string {
  if (!session) return "";
  const visibles = formation.exemple.etapes.slice(0, session.etapesVues);
  const liste = visibles.length
    ? `<ol class="formation-etapes">${visibles.map((etape) => `<li>${esc(etape)}</li>`).join("")}</ol>`
    : "";
  const reste = session.etapesVues < formation.exemple.etapes.length;
  const libelle = reste ? "Étape suivante" : "Faire l'exercice";
  return `<p>${esc(formation.exemple.donnees)}</p>
    ${liste}
    <div class="actions">
      <button type="button" data-action="formation-suite">${libelle}</button>
      ${boutonPasser()}
    </div>`;
}

function exerciceHtml(formation: FormationN2): string {
  if (!session) return "";
  const messageCle = formation.exercice.messageCle ? `<p class="formation-cle">${esc(formation.exercice.messageCle)}</p>` : "";
  const champs = formation.exercice.saisies.map((saisie) => champHtml(saisie.id, saisie.libelle, saisie.attendu)).join("");
  return `<p>${esc(formation.exercice.enonce)}</p>
    <p>${esc(formation.exercice.consigne)}</p>
    ${messageCle}
    <p class="formation-regle">La première erreur donne un indice. La deuxième affiche la réponse. Le badge est donné dans les deux cas : cet exercice ne compte pas dans la note.</p>
    <form data-form="n2-formation">
      ${champs}
      <div class="actions">
        <button type="submit">Vérifier</button>
        ${boutonPasser()}
      </div>
    </form>`;
}

function champHtml(id: string, libelle: string, attendu: number | string): string {
  const champ = session?.champs[id];
  const message = champ?.message ? `<p class="${champ.correctionAffichee ? "alerte" : champ.resolu ? "ok" : "alerte"}" role="status">${esc(champ.message)}</p>` : "";
  if (champ?.resolu) return `<div class="champ"><strong>${esc(libelle)}</strong>${message}</div>`;
  if (typeof attendu === "string" && session) {
    const formation = formationParId(session.id);
    const saisie = formation.exercice.saisies.find((item) => item.id === id);
    if (saisie?.id === "machine") {
      const radios = ["A", "B", "C", "D", "E"]
        .map((lettre) => {
          const coche = champ?.brut === lettre ? "checked" : "";
          return `<label class="ligne"><input type="radio" name="machine" value="${lettre}" ${coche}><span>Machine ${lettre}</span></label>`;
        })
        .join("");
      return `<fieldset><legend>${esc(libelle)}</legend>${radios}${message}</fieldset>`;
    }
  }
  const valeur = champ?.brut ? ` value="${esc(champ.brut)}"` : "";
  return `<div class="champ"><label>${esc(libelle)}<input name="${esc(id)}" inputmode="decimal" autocomplete="off"${valeur}></label>${message}</div>`;
}

function badgeHtml(formation: FormationN2): string {
  const niveau = niveauSalaireCosmetique(etat.badges.length);
  return `<p class="ok">Badge obtenu.</p>
    <p class="formation-badge">${esc(formation.badge)}</p>
    <p>Capacité : ${esc(formation.capacite)}.</p>
    <p>Salaire affiché : niveau ${niveau} sur 9. Il ne change ni l'enveloppe, ni la note.</p>
    <div class="actions"><button type="button" data-action="formation-continuer">Continuer</button></div>`;
}

function tempsHtml(etape: Etape): string {
  const ordre: Etape[] = ["formule", "exemple", "exercice"];
  const libelles = ["1. Formule", "2. Exemple", "3. Exercice"];
  const index = etape === "badge" ? 3 : ordre.indexOf(etape);
  const items = libelles
    .map((libelle, i) => {
      const classe = i < index ? "faite" : i === index ? "active" : "";
      return `<li class="${classe}">${libelle}</li>`;
    })
    .join("");
  return `<ol class="formation-temps">${items}</ol>`;
}

function boutonPasser(): string {
  return `<button type="button" class="secondaire" data-action="formation-passer">Passer et reporter</button>`;
}

function esc(valeur: string): string {
  return valeur.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] ?? c);
}
