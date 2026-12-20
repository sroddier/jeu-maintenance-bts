import {
  evaluerSaisieFormationN3,
  formationN3ParId,
  type FormationN3,
  type IdFormationN3,
} from "../sim/formations-n3";

type Etape = "formule" | "exemple" | "exercice" | "badge";

interface ChampSession {
  brut: string;
  essais: number;
  resolu: boolean;
  correctionAffichee: boolean;
  message: string;
}

interface SessionFormationN3 {
  id: IdFormationN3;
  etape: Etape;
  etapesVues: number;
  champs: Record<string, ChampSession>;
  revoir: boolean;
}

let session: SessionFormationN3 | null = null;
let annonce = "";

export function reinitialiserSessionFormationN3(): void {
  session = null;
  annonce = "";
}

export function annonceFormationN3(): string {
  return annonce;
}

export function sessionFormationN3(): { id: IdFormationN3; revoir: boolean } | null {
  if (!session) return null;
  return { id: session.id, revoir: session.revoir };
}

export function ouvrirRevisionN3(id: IdFormationN3): void {
  session = ouvrirSession(id, true);
  annonce = "";
}

/** Ouvre F9, F11 ou F10 au début de la semaine prévue, si elle n'est pas déjà faite. */
export function preparerFormationN3(tour: number, phase: string, faites: readonly IdFormationN3[]): boolean {
  if (session) return true;
  if (phase !== "planifier") return false;
  const formation = formationN3ParIdSiTour(tour);
  if (!formation) return false;
  if (faites.includes(formation.id)) return false;
  session = ouvrirSession(formation.id, false);
  return true;
}

export function htmlFormationN3(): string {
  if (!session) return "";
  const formation = formationN3ParId(session.id);
  const report = annonce ? `<p class="alerte">${esc(annonce)}</p>` : "";
  return `<section class="carte formation" aria-labelledby="titre-formation-n3">
    ${report}
    <p class="formation-kicker">Semaine ${formation.tour} · formation ${formation.id}</p>
    ${tempsHtml(session.etape)}
    <h2 id="titre-formation-n3">${esc(formation.nom)}</h2>
    ${corps(formation)}
  </section>`;
}

export type ActionFormationN3 = "suite" | "passer" | "continuer" | "fermer";

export function clicFormationN3(action: string): ActionFormationN3 | null {
  if (!session) return null;
  if (action === "formation-n3-suite") {
    annonce = "";
    avancer();
    return "suite";
  }
  if (action === "formation-n3-passer") {
    if (session.revoir) {
      session = null;
      return "fermer";
    }
    session = null;
    annonce = "Formation reportée. Tu pourras la revoir depuis ta carte.";
    return "passer";
  }
  if (action === "formation-n3-continuer" || action === "formation-n3-fermer") {
    session = null;
    annonce = "";
    return action === "formation-n3-fermer" ? "fermer" : "continuer";
  }
  return null;
}

export function soumettreFormationN3(data: FormData): "faite" | "revoir" | "encours" {
  if (!session || session.etape !== "exercice") return "encours";
  annonce = "";
  const formation = formationN3ParId(session.id);
  for (const saisie of formation.exercice.saisies) {
    const champ = session.champs[saisie.id];
    if (!champ || champ.resolu) continue;
    const brut = String(data.get(saisie.id) ?? "");
    champ.brut = brut;
    const resultat = evaluerSaisieFormationN3(saisie, brut);
    if (resultat.ok) {
      champ.resolu = true;
      champ.correctionAffichee = false;
      champ.message = "Juste.";
    } else {
      champ.essais += 1;
      if (champ.essais >= 2) {
        champ.resolu = true;
        champ.correctionAffichee = true;
        champ.message = `Correction : ${saisie.attendu}.`;
      } else {
        champ.message = "Pas encore. Relis la formule, puis réessaie.";
      }
    }
  }
  if (formation.exercice.saisies.some((saisie) => !session?.champs[saisie.id]?.resolu)) return "encours";
  session.etape = "badge";
  return session.revoir ? "revoir" : "faite";
}

function formationN3ParIdSiTour(tour: number): FormationN3 | null {
  if (tour === 2) return formationN3ParId("F9");
  if (tour === 3) return formationN3ParId("F11");
  if (tour === 6) return formationN3ParId("F10");
  return null;
}

function ouvrirSession(id: IdFormationN3, revoir: boolean): SessionFormationN3 {
  const champs: Record<string, ChampSession> = {};
  for (const saisie of formationN3ParId(id).exercice.saisies) {
    champs[saisie.id] = { brut: "", essais: 0, resolu: false, correctionAffichee: false, message: "" };
  }
  return { id, etape: "formule", etapesVues: 0, champs, revoir };
}

function avancer(): void {
  if (!session) return;
  const formation = formationN3ParId(session.id);
  if (session.etape === "formule") {
    session.etape = "exemple";
    return;
  }
  if (session.etape === "exemple") {
    if (session.etapesVues < formation.exemple.etapes.length) session.etapesVues += 1;
    else session.etape = "exercice";
  }
}

function corps(formation: FormationN3): string {
  if (!session) return "";
  if (session.etape === "formule") {
    return `<p>${esc(formation.formule)}</p>
      <div class="actions">
        <button type="button" data-action="formation-n3-suite">Voir l'exemple</button>
        ${boutonPasser()}
      </div>`;
  }
  if (session.etape === "exemple") {
    const visibles = formation.exemple.etapes.slice(0, session.etapesVues);
    const liste = visibles.length ? `<ol class="formation-etapes">${visibles.map((etape) => `<li>${esc(etape)}</li>`).join("")}</ol>` : "";
    const reste = session.etapesVues < formation.exemple.etapes.length;
    return `<p>${esc(formation.exemple.donnees)}</p>
      ${liste}
      <div class="actions">
        <button type="button" data-action="formation-n3-suite">${reste ? "Étape suivante" : "Faire l'exercice"}</button>
        ${boutonPasser()}
      </div>`;
  }
  if (session.etape === "exercice") {
    const champs = formation.exercice.saisies.map((saisie) => champHtml(saisie.id, saisie.libelle)).join("");
    return `<p>${esc(formation.exercice.enonce)}</p>
      <p class="formation-regle">La première erreur donne un indice. La deuxième affiche la réponse. L'exercice de formation ne compte pas dans la note : les preuves du bilan, si.</p>
      <form data-form="n3-formation">
        ${champs}
        <div class="actions">
          <button type="submit">Vérifier</button>
          ${boutonPasser()}
        </div>
      </form>`;
  }
  if (session.revoir) {
    return `<p class="ok">Tu revois cette formation. La note ne change pas.</p>
      <div class="actions"><button type="button" data-action="formation-n3-fermer">Fermer</button></div>`;
  }
  return `<p class="ok">Formation ${esc(formation.id)} terminée.</p>
    <div class="actions"><button type="button" data-action="formation-n3-continuer">Continuer</button></div>`;
}

function champHtml(id: string, libelle: string): string {
  const champ = session?.champs[id];
  const message = champ?.message
    ? `<p class="${champ.correctionAffichee ? "alerte" : champ.resolu ? "ok" : "alerte"}" role="status">${esc(champ.message)}</p>`
    : "";
  if (champ?.resolu) return `<div class="champ"><strong>${esc(libelle)}</strong>${message}</div>`;
  const valeur = champ?.brut ? ` value="${esc(champ.brut)}"` : "";
  return `<div class="champ"><label>${esc(libelle)}<input name="${esc(id)}" inputmode="decimal" autocomplete="off"${valeur}></label>${message}</div>`;
}

function tempsHtml(etape: Etape): string {
  const ordre: Etape[] = ["formule", "exemple", "exercice"];
  const libelles = ["1. Formule", "2. Exemple", "3. Exercice"];
  const index = etape === "badge" ? 3 : ordre.indexOf(etape);
  return `<ol class="formation-temps">${libelles
    .map((libelle, i) => `<li class="${i < index ? "faite" : i === index ? "active" : ""}">${libelle}</li>`)
    .join("")}</ol>`;
}

function boutonPasser(): string {
  if (session?.revoir) return `<button type="button" class="secondaire" data-action="formation-n3-fermer">Fermer</button>`;
  return `<button type="button" class="secondaire" data-action="formation-n3-passer">Passer et reporter</button>`;
}

function esc(valeur: string): string {
  return valeur.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] ?? c);
}
