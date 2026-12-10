import {
  apresTentative,
  evaluerSaisieFormation,
  exerciceResolu,
  formationAOuvrir,
  formationParId,
  niveauSalaireCosmetique,
  tentativeVierge,
  type EtatFormations,
  type FormationN2,
  type IdFormation,
  type MomentFormation,
  type TentativeFormation,
} from "../sim/formations-n2";

/**
 * Écran de formation. Les badges sont dans la partie (sauvegarde et journal).
 * Ici, seulement l'écran en cours : étape, saisie, ou relecture depuis la carte.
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
  revoir: boolean;
}

let session: SessionFormation | null = null;
let annonce = "";

export function reinitialiserSessionFormation(): void {
  session = null;
  annonce = "";
}

export function annonceFormation(): string {
  return annonce;
}

/** Ouvre la formation due, s'il y en a une. Vrai tant qu'un écran de formation est affiché. */
export function preparerFormation(etat: EtatFormations, tour: number, phase: string): boolean {
  if (session) return true;
  if (phase !== "goulot" && phase !== "bilan") return false;
  const moment: MomentFormation = phase === "goulot" ? "avant-goulot" : "bilan";
  const id = formationAOuvrir(etat, tour, moment);
  if (!id) return false;
  session = ouvrirSession(id, false);
  return true;
}

export function ouvrirRevision(id: IdFormation): void {
  session = ouvrirSession(id, true);
  annonce = "";
}

export function sessionFormation(): { id: IdFormation; revoir: boolean } | null {
  if (!session) return null;
  return { id: session.id, revoir: session.revoir };
}

export function fermerSessionFormation(): void {
  session = null;
}

export function htmlFormation(tour: number, nombreBadges: number): string {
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
    ${corps(formation, nombreBadges)}
  </section>`;
}

export type ActionFormation = "suite" | "passer" | "continuer" | "fermer";

export function clicFormation(action: string): ActionFormation | null {
  if (!session) return null;
  if (action === "formation-suite") {
    annonce = "";
    avancer();
    return "suite";
  }
  if (action === "formation-passer") {
    if (session.revoir) {
      session = null;
      return "fermer";
    }
    session = null;
    annonce = "Formation reportée au prochain bilan. Elle ne compte pas dans la note.";
    return "passer";
  }
  if (action === "formation-continuer" || action === "formation-fermer") {
    session = null;
    annonce = "";
    return action === "formation-fermer" ? "fermer" : "continuer";
  }
  return null;
}

export function soumettreFormation(data: FormData): "badge" | "revoir" | "encours" {
  if (!session || session.etape !== "exercice") return "encours";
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
  if (!exerciceResolu(session.champs, formation.exercice.saisies)) return "encours";
  session.etape = "badge";
  return session.revoir ? "revoir" : "badge";
}

function ouvrirSession(id: IdFormation, revoir: boolean): SessionFormation {
  const champs: Record<string, ChampSession> = {};
  for (const saisie of formationParId(id).exercice.saisies) {
    champs[saisie.id] = { ...tentativeVierge(), brut: "" };
  }
  return { id, etape: "formule", etapesVues: 0, champs, revoir };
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

function corps(formation: FormationN2, nombreBadges: number): string {
  if (!session) return "";
  if (session.etape === "formule") return formuleHtml(formation);
  if (session.etape === "exemple") return exempleHtml(formation);
  if (session.etape === "exercice") return exerciceHtml(formation);
  return badgeHtml(formation, nombreBadges);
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

function badgeHtml(formation: FormationN2, nombreBadges: number): string {
  if (session?.revoir) {
    return `<p class="ok">Tu revois cette formation. Le badge est déjà à toi, et la note ne change pas.</p>
      <p class="formation-badge">${esc(formation.badge)}</p>
      <p>Capacité : ${esc(formation.capacite)}.</p>
      <div class="actions"><button type="button" data-action="formation-fermer">Fermer</button></div>`;
  }
  const niveau = niveauSalaireCosmetique(nombreBadges);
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
  if (session?.revoir) return `<button type="button" class="secondaire" data-action="formation-fermer">Fermer</button>`;
  return `<button type="button" class="secondaire" data-action="formation-passer">Passer et reporter</button>`;
}

function esc(valeur: string): string {
  return valeur.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] ?? c);
}
