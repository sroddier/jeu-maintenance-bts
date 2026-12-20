import { EXERCICE_LIGNE, photoExerciceLigne } from "../sim/exercice-ligne";
import { formatEuros, formatHeures, formatNombre, formatPourcent, libelleHoraire } from "../sim/format";
import { ORDRE_LIGNE, type PhotoLigne } from "../sim/ligne-n2";
import { NIVEAU_2, TECHNICIENS_N2, catalogueEpi, confortManquant, epiAttendu, epiComplet, idGoulot, obligatoiresVerrouilles, preparerBon, type DemandeDepassement, type LigneAchat } from "../sim/niveau2-regles";
import {
  appliquerNiveau2,
  champsPhoto,
  contexteIndicateur,
  devisInterventionN2,
  evaluerNiveau2,
  quantiteEnCommandeN2,
  quantiteStockN2,
  demarrerNiveau2,
  restaurerPartieN2,
  type ChoixN2,
  type DecisionN2,
  type PartieN2,
} from "../sim/partie-niveau2";
import { queteParId } from "../sim/quetes";
import { creditCalcul, evaluerCalcul, MENTION_PREUVE_GMAO, type ChampCalcul } from "../sim/saisie-niveau2";
import { type QcmLecture } from "../sim/lecture-qcm";
import { defiParId, texteAffectation } from "../sim/competences-n2";
import {
  choixDiagnostic,
  cleMelangeDiagnostic,
  ficheDiagnostic,
  libelleFamille,
  supplementDiagnostic,
  PENALITE_DIAGNOSTIC_H,
  type EtatDiagnostic,
  type FamilleDiagnostic,
} from "../sim/diagnostic-n2";
import { depannageAutorise, heuresParSemaine, pieceParRef, regleDepannage, usine } from "../sim/usine";
import { actionParId, ACTIONS_PREVENTIVES, TAUX_SAMEDI_EUR_H, tacheDuTour } from "../sim/variete-n2";
import { urlPublic } from "../narration/images";
import { carteVisiteClient } from "../narration/visite";
import { URL_ENVOI_SCORES } from "../online/config";
import { deposerResultat } from "../online/envoi";
import { clientFeuille, messageApresEnvoi, urlEnvoiUtilisable } from "../online/feuille";
import { dejaEnvoye } from "../online/file";
import { ligneValide, nombreEnvoi, versionCourante, type LigneResultat } from "../online/ligne";
import { normaliserPseudo, pseudoValide } from "../online/pseudo";
import { stockageNavigateur } from "../online/stockage";
import { htmlPieces, lignesPieces, type EtatStockInventaire } from "./inventaire";
import { htmlCarte } from "./carte-joueur";
import { htmlIllustrationPanne } from "./illustration-panne";
import { colonnesBadgesPrevu, estIdFormation } from "../sim/formations-n2";
import { detailNiveau2 } from "../online/detail-points";
import {
  annonceFormation,
  clicFormation,
  htmlFormation,
  ouvrirRevision,
  preparerFormation,
  reinitialiserSessionFormation,
  sessionFormation,
  soumettreFormation,
} from "./formation";

const CLE = "jeu-maintenance-bts-niveau2";
const CLE_ID = "jeu-maintenance-bts-id-niveau2";

type Surface = "off" | "partie" | "exercice";

interface BrouillonAction {
  nature: "palliatif" | "curatif";
  intervenant: "interne" | "sous_traitance";
  approvisionnement: "" | "stock" | "express" | "standard";
  curatifDiffere: boolean;
  techniciens: string[];
  epi: string[];
  montant: string;
}

let surface: Surface = "off";
let partie: PartieN2 | null = null;
let flash = "";
let brouillonLignes: LigneAchat[] = [];
let preventifBrouillon = "aucune";
let saisieRef = "";
let saisieQte = "1";
let saisieDelai: "standard" | "express" = "standard";
let montantsDemande: Record<string, string> = {};
let brouillon: BrouillonAction = brouillonVierge();
let panneCle = "";
let magasin = false;
let carte = false;
let exercice: { photo: PhotoLigne; champs: ChampCalcul[] } | null = null;
let statutScore = "";
let redessiner: () => void = () => undefined;

export function brancherDessinNiveau2(fn: () => void): void {
  redessiner = fn;
}

export function surfaceNiveau2(): Surface {
  return surface;
}

export function quitterNiveau2(): void {
  surface = "off";
  magasin = false;
  carte = false;
}

export function commencerNiveau2(seed: string, pseudo: string): void {
  reinitialiserSessionFormation();
  carte = false;
  partie = demarrerNiveau2(seed, pseudo);
  surface = "partie";
  flash = "";
  brouillonLignes = [];
  preventifBrouillon = "aucune";
  montantsDemande = {};
  magasin = false;
  statutScore = "";
  localStorage.setItem(CLE_ID, crypto.randomUUID());
  sauver();
}

export function reprendreNiveau2(): boolean {
  const lu = lireSauvegarde();
  if (!lu) return false;
  reinitialiserSessionFormation();
  carte = false;
  partie = restaurerPartieN2(lu);
  surface = "partie";
  flash = "";
  return true;
}

export function ouvrirExerciceLigne(): void {
  const photo = photoExerciceLigne();
  exercice = { photo, champs: champsPhoto(photo) };
  surface = "exercice";
  flash = "";
}

export function sauverNiveau2SiBesoin(): void {
  if (surface === "partie") sauver();
}

export function texteStatutNiveau2(): string {
  return statutScore;
}

export function pageNiveau2(): string {
  if (surface === "exercice") {
    if (partie && sessionFormation()?.revoir) {
      return `${bandeau()}<main class="page">${htmlFormation(partie.tour, partie.formations.badges.length)}</main>`;
    }
    return pageExercice();
  }
  if (!partie) return "";
  if (preparerFormation(partie.formations, partie.tour, partie.phase)) {
    return `${bandeau()}<main class="page">
      ${pas()}
      ${htmlFormation(partie.tour, partie.formations.badges.length)}
      ${magasin ? magasinHtml() : ""}
      ${carte ? htmlCarte(partie.pseudo, partie.formations, partie.competences, partie.debloques) : ""}
    </main>`;
  }
  if (partie.phase === "termine") return pageFin();
  const annonce = annonceFormation();
  return `${bandeau()}<main class="page">
    ${pas()}
    ${annonce ? `<p class="alerte">${esc(annonce)}</p>` : ""}
    ${flash ? `<p class="alerte rouge">${esc(flash)}</p>` : ""}
    ${tableau()}
    ${zone()}
    ${magasin ? magasinHtml() : ""}
    ${carte ? htmlCarte(partie.pseudo, partie.formations, partie.competences, partie.debloques) : ""}
  </main>`;
}

export function clicNiveau2(bouton: HTMLElement): boolean {
  const action = bouton.dataset.action;
  const form = bouton.closest("form");
  if (action === "exercice-ligne") {
    ouvrirExerciceLigne();
    return true;
  }
  if (action === "reprendre-n2") return reprendreNiveau2();
  if (action === "oublier-n2") {
    localStorage.removeItem(CLE);
    if (surface === "partie") {
      partie = null;
      surface = "off";
    }
    return true;
  }
  if (surface === "off") return false;
  if (action === "inventaire") {
    magasin = true;
    return true;
  }
  if (action === "fermer-inventaire") {
    magasin = false;
    return true;
  }
  if (action === "carte") {
    carte = true;
    return true;
  }
  if (action === "fermer-carte") {
    carte = false;
    return true;
  }
  if (action === "revoir-formation") {
    const id = bouton.dataset.formation ?? "";
    if (!partie || !estIdFormation(id) || !partie.formations.badges.includes(id)) return true;
    carte = false;
    ouvrirRevision(id);
    return true;
  }
  if (action === "accueil") {
    quitterNiveau2();
    return false;
  }
  if (!partie && surface !== "exercice") return false;
  if (action === "ajouter-ligne" && form) {
    ajouterLigne(form);
    return true;
  }
  if (action === "retirer-ligne") {
    const index = Number(bouton.dataset.index);
    if (index >= 0) brouillonLignes.splice(index, 1);
    return true;
  }
  if (action === "passer-quete") {
    agir({ type: "quete", reponses: null });
    return true;
  }
  if (
    partie &&
    (action === "formation-suite" ||
      action === "formation-passer" ||
      action === "formation-continuer" ||
      action === "formation-fermer")
  ) {
    const enCours = sessionFormation();
    const effet = clicFormation(action);
    if (effet === "passer" && enCours && !enCours.revoir) {
      agir({ type: "formation", id: enCours.id, issue: "reportee" });
    }
    if (effet === "fermer") carte = true;
    return effet !== null;
  }
  if (action === "lire") {
    agir({ type: "lire" });
    return true;
  }
  if (action === "tour-suivant") {
    agir({ type: "tour-suivant" });
    return true;
  }
  if (action === "export-n2" && partie) {
    telecharger();
    return true;
  }
  if (action === "rejouer-n2" && partie) {
    commencerNiveau2(partie.seedLabel, partie.pseudo);
    return true;
  }
  return false;
}

export function submitNiveau2(form: HTMLFormElement): boolean {
  const kind = form.dataset.form ?? "";
  if (!kind.startsWith("n2-")) return false;
  const data = new FormData(form);
  flash = "";
  if (kind === "n2-goulot") {
    agir({ type: "goulot", equipement: String(data.get("equipement") ?? "") });
    return true;
  }
  if (kind === "n2-arbitrage") {
    const choix = String(data.get("choix") ?? "");
    if (!choix) {
      flash = "Choisis une réponse.";
      return true;
    }
    agir({ type: "arbitrage", choix });
    return true;
  }
  if (kind === "n2-planning") {
    const demandes = demandesDepuis(data);
    const preventif = String(data.get("preventif") ?? preventifBrouillon);
    if (preventif) preventifBrouillon = preventif;
    agir({ type: "planning", commandes: brouillonLignes, demandes, preventif: preventif || null });
    if (!partie?.erreur) {
      brouillonLignes = [];
      preventifBrouillon = "aucune";
      montantsDemande = {};
    }
    return true;
  }
  if (kind === "n2-quete") {
    const a = String(data.get("q0") ?? "");
    const b = String(data.get("q1") ?? "");
    if (!a || !b) {
      flash = "Réponds aux deux questions, ou laisse l'outil verrouillé.";
      return true;
    }
    agir({ type: "quete", reponses: [a, b] });
    return true;
  }
  if (kind === "n2-intervention") {
    lireBrouillon(data);
    const choix = choixDepuis();
    if (!choix) {
      flash = "Choisis l'approvisionnement de la pièce.";
      return true;
    }
    agir({ type: "intervention", choix });
    return true;
  }
  if (kind === "n2-diagnostic" && partie?.panne) {
    const famille = String(data.get("famille") ?? "");
    const mode = String(data.get("mode") ?? "");
    if (partie.panne.diagnostic?.etape === "famille") {
      if (famille !== "mecanique" && famille !== "electrique") {
        flash = "Choisis la famille : mécanique ou électricité.";
        return true;
      }
      agir({ type: "diagnostic", famille: famille as FamilleDiagnostic });
      return true;
    }
    if (!mode) {
      flash = "Choisis le mode de défaillance.";
      return true;
    }
    const index = Number(mode);
    const choix = choixDiagnostic(partie.panne.modeId, cleMelangeDiagnostic(partie.seedLabel, partie.panne.modeId, partie.panne.heure));
    const retenu = choix[index]?.id;
    if (!retenu) {
      flash = "Choisis le mode de défaillance.";
      return true;
    }
    agir({ type: "diagnostic", mode: retenu });
    return true;
  }
  if (kind === "n2-mini-defi" && partie?.panne) {
    const reponse = String(data.get("reponse") ?? "");
    if (!reponse) {
      flash = "Choisis une réponse.";
      return true;
    }
    agir({ type: "mini-defi", reponse });
    return true;
  }
  if (kind === "n2-saisie" && partie?.bilan) {
    const valeurs: Record<string, string> = {};
    for (const champ of partie.bilan.champs) if (!champ.resolu) valeurs[champ.id] = String(data.get(champ.id) ?? "");
    const qcm: Record<string, string> = {};
    for (const question of partie.bilan.qcm ?? []) if (!question.resolu) qcm[question.id] = String(data.get(`qcm-${question.id}`) ?? "");
    agir({ type: "saisie", valeurs, qcm });
    return true;
  }
  if (kind === "n2-formation" && partie) {
    const enCours = sessionFormation();
    const issu = soumettreFormation(data);
    if (issu === "badge" && enCours && !enCours.revoir) {
      agir({ type: "formation", id: enCours.id, issue: "badge" });
    }
    return true;
  }
  if (kind === "n2-exercice" && exercice) {
    for (const champ of exercice.champs) {
      if (champ.resolu) continue;
      const resultat = evaluerCalcul(champ.id, String(data.get(champ.id) ?? ""), contexteIndicateur(exercice.photo, champ.id, champ.attendu));
      champ.valeurSaisie = resultat.valeur;
      if (resultat.ok) {
        champ.resolu = true;
        champ.correctionAffichee = false;
        champ.dernierMessage = resultat.indice;
      } else {
        champ.essais += 1;
        champ.resolu = champ.essais >= 2;
        champ.correctionAffichee = champ.essais >= 2;
        champ.dernierMessage = champ.essais >= 2 ? resultat.correction : resultat.indice;
      }
    }
    return true;
  }
  return true;
}

export function changeNiveau2(form: HTMLFormElement): boolean {
  if (form.dataset.form !== "n2-intervention") return false;
  lireBrouillon(new FormData(form));
  flash = "";
  return true;
}

function agir(decision: DecisionN2): void {
  if (!partie) return;
  const suivante = appliquerNiveau2(partie, decision);
  if (suivante.erreur) {
    flash = suivante.erreur;
    return;
  }
  flash = "";
  partie = suivante;
  sauver();
  if (partie.phase === "termine") void envoyerScore();
}

function bandeau(): string {
  const seed = partie?.seedLabel ?? "exercice";
  return `<header class="bandeau"><div class="bandeau-interne">
    <div class="bandeau-haut">
      <div class="bandeau-texte">
        <p class="kicker">Boissons des Calanques · ligne L1 · niveau 2</p>
        <h1>Chef du service maintenance</h1>
        <p class="meta-bandeau">${esc(usine.organisation.produit)} · graine ${esc(seed)}</p>
      </div>
      <div class="bandeau-actions">
        ${partie ? `<button type="button" class="bouton-inventaire" data-action="carte">Ma carte</button>` : ""}
        <button type="button" class="bouton-inventaire" data-action="inventaire">Inventaire</button>
      </div>
    </div>
  </div></header>`;
}

function pas(): string {
  if (!partie) return "";
  const ordre = ["planifier", "quete", "evenements", "intervenir", "bilan"] as const;
  const libelles = ["Planifier", "Quête", "Événements", "Intervenir", "Bilan"];
  const index = ordre.indexOf(partie.phase as (typeof ordre)[number]);
  return `<ol class="phases">${libelles
    .map((libelle, i) => `<li class="phase${index >= 0 && i === index ? " active" : index >= 0 && i < index ? " faite" : ""}">${libelle}</li>`)
    .join("")}<li class="phase">Semaine ${partie.tour} / ${NIVEAU_2.nbTours}</li></ol>`;
}

function tableau(): string {
  if (!partie) return "";
  const montreGoulot = partie.goulotChoisi !== null;
  const goulot = idGoulot();
  const enPanne = partie.panne?.eqId ?? "";
  const machines = ORDRE_LIGNE.map((id) => {
    const eq = usine.equipements.find((item) => item.id_equipement === id);
    const cadence = eq?.cadence_nominale_bouteilles_par_h ?? 0;
    const estGoulot = montreGoulot && id === goulot;
    const tombee = id === enPanne;
    const classe = `${estGoulot ? "machine goulot" : "machine"}${tombee ? " arret" : ""}`;
    const etiquette = tombee ? "<span>en panne</span>" : estGoulot ? "<span>goulot</span>" : "<span>en ligne</span>";
    return `<div class="${classe}"><strong>${esc(nom(id))}</strong>${etiquette}<span>${formatNombre(cadence, 0)} b/h</span></div>`;
  }).join("");
  const malade = partie.maladeId ? TECHNICIENS_N2.find((tech) => tech.id === partie?.maladeId) : null;
  return `<section class="carte">
    <div class="ligne-machines">${machines}</div>
    ${malade ? `<p class="alerte">${esc(malade.prenom)} est malade cette semaine.</p>` : ""}
    <div class="chiffres" style="margin-top:12px">
      <div class="chiffre"><b>${formatEuros(partie.enveloppeEur)}</b><span>enveloppe / ${formatEuros(NIVEAU_2.budgetGlobalEur)}</span></div>
      <div class="chiffre"><b>${formatEuros(partie.cumulPiecesEur)}</b><span>plafond pièces / ${formatEuros(NIVEAU_2.plafondPiecesEur)}</span></div>
      <div class="chiffre"><b>${formatEuros(partie.possessionCumulee)}</b><span>possession affichée, hors enveloppe</span></div>
      <div class="chiffre"><b>3</b><span>Sofia élec. · Lucas et Wissam méca.</span></div>
    </div>
  </section>`;
}

function zone(): string {
  if (!partie) return "";
  if (partie.phase === "goulot") return ecranGoulot();
  if (partie.phase === "planifier" && tacheEnAttente()) return ecranArbitrage();
  if (partie.phase === "planifier") return ecranPlanning();
  if (partie.phase === "quete") return ecranQuete();
  if (partie.phase === "evenements") return ecranEvenements();
  if (partie.phase === "intervenir") return ecranIntervenir();
  return ecranBilan();
}

function ecranGoulot(): string {
  const choix = ORDRE_LIGNE.map((id) => {
    const eq = usine.equipements.find((item) => item.id_equipement === id);
    return `<label class="ligne"><input type="radio" name="equipement" value="${id}" required>
      <span><strong>${esc(nom(id))}</strong><br><span class="muted">${formatNombre(eq?.cadence_nominale_bouteilles_par_h ?? 0, 0)} bouteilles/h</span></span></label>`;
  }).join("");
  return `<section class="carte"><h2>Désigner le goulot</h2>
    <p>Un seul essai, d'après les cadences. L'Ao n'est pas affichée.</p>
    <form data-form="n2-goulot">${choix}
      <div class="actions"><button type="submit">Valider le goulot</button></div>
    </form></section>`;
}

function ecranPlanning(): string {
  if (!partie) return "";
  const options = usine.pieces
    .map((piece) => `<option value="${esc(piece.ref)}">${esc(piece.ref)} — ${esc(piece.designation)}</option>`)
    .join("");
  const alertes = usine.pieces
    .filter((piece) => quantiteStockN2(partie!, piece.ref) + quantiteEnCommandeN2(partie!, piece.ref) < piece.stock_mini)
    .map((piece) => `${piece.ref} sous le mini (${quantiteStockN2(partie!, piece.ref)} / ${piece.stock_mini})`)
    .join(" · ");
  const apercu = preparerBon(partie.cumulPiecesEur, brouillonLignes, demandesCourantes());
  const lignes = brouillonLignes
    .map((ligne, index) => {
      const resolue = apercu.lignes[index];
      const piece = pieceParRef(ligne.ref);
      const alerte = resolue?.depasse ? `<p class="alerte">Plafond pièces dépassé. Demande de dépassement : montant au tarif standard.</p>
        <label>Montant standard (€)<input name="montant-${esc(ligne.ref)}-${ligne.qte}" inputmode="decimal" value="${esc(montantsDemande[cleDemande(ligne)] ?? "")}"></label>` : "";
      return `<li><strong>${esc(ligne.ref)}</strong> × ${ligne.qte} · ${ligne.delai === "express" ? "express" : "standard"} · ${formatEuros(piece.prix_unitaire_eur)}
        <button type="button" class="secondaire" data-action="retirer-ligne" data-index="${index}">Retirer</button>
        ${alerte}</li>`;
    })
    .join("");
  return `<section class="carte"><h2>Bon de commande — semaine ${partie.tour}</h2>
    <p>Référence, quantité, standard ou express. Le choix express n'est pas noté. Passation : ${formatEuros(usine.couts.cout_passation_commande_eur ?? 0)} par bon qui part. Délai propre à chaque pièce. Un retard de R semaines peut tomber (10 %).</p>
    ${alertes ? `<p class="alerte">${esc(alertes)}</p>` : `<p class="muted">Aucune référence sous le stock mini.</p>`}
    <form data-form="n2-planning">
      <div class="grille-saisie">
        <label>Référence<input name="ref" list="refs-n2" value="${esc(saisieRef)}" autocomplete="off"></label>
        <datalist id="refs-n2">${options}</datalist>
        <label>Quantité<input name="qte" inputmode="numeric" value="${esc(saisieQte)}"></label>
        <label>Délai<select name="delai">
          <option value="standard" ${saisieDelai === "standard" ? "selected" : ""}>Standard</option>
          <option value="express" ${saisieDelai === "express" ? "selected" : ""}>Express (+${formatNombre(usine.couts.majoration_express_pct, 0)} %)</option>
        </select></label>
      </div>
      <div class="actions"><button type="button" class="secondaire" data-action="ajouter-ligne">Ajouter la ligne</button></div>
      ${lignes ? `<ul class="recit">${lignes}</ul>` : `<p class="muted">Aucune ligne pour l'instant. Un bon vide est possible.</p>`}
      <p class="muted">Pièces au tarif standard dans le plafond de ${formatEuros(NIVEAU_2.plafondPiecesEur)}, hors P-REM-04. L'express et la passation restent dans l'enveloppe de ${formatEuros(NIVEAU_2.budgetGlobalEur)}.</p>
      ${blocPreventifSamedi()}
      <div class="actions"><button type="submit">Valider le bon et lancer la semaine</button></div>
    </form>
    ${rappelPreventif()}
    ${rappelChoixSamedi()}
  </section>`;
}

function tacheEnAttente(): boolean {
  const courante = partie;
  if (!courante) return false;
  const tache = tacheDuTour(courante.tour);
  if (!tache) return false;
  return !courante.arbitrages.some((item) => item.tour === courante.tour);
}

function ecranArbitrage(): string {
  if (!partie) return "";
  const tache = tacheDuTour(partie.tour);
  if (!tache) return "";
  const radios = tache.choix
    .map(
      (choix) =>
        `<label class="ligne"><input type="radio" name="choix" value="${esc(choix.id)}" required><span>${esc(choix.texte)}</span></label>`,
    )
    .join("");
  const plafond =
    partie.tour === 6
      ? `<p class="muted">Plafond pièces déjà engagé : ${formatEuros(partie.cumulPiecesEur)} / ${formatEuros(NIVEAU_2.plafondPiecesEur)}.</p>`
      : "";
  return `<section class="carte"><h2>${esc(tache.titre)} — semaine ${partie.tour}</h2>
    <p>${esc(tache.enonce)}</p>
    ${plafond}
    <form data-form="n2-arbitrage">
      <fieldset><legend>Un seul choix</legend>${radios}</fieldset>
      <p class="muted">Une tâche courte, avant le bon de commande. Elle ne change pas les 18 points de calculs, ni les 5 du bon, ni les 2 du dépassement.</p>
      <div class="actions"><button type="submit">Valider</button></div>
    </form>
  </section>`;
}

function blocPreventifSamedi(): string {
  if (!partie || partie.tour < 4) return "";
  const radio = (id: string, texte: string) =>
    `<label class="ligne"><input type="radio" name="preventif" value="${esc(id)}" ${preventifBrouillon === id ? "checked" : ""} required><span>${esc(texte)}</span></label>`;
  const options = [
    radio("aucune", "Aucune action ce samedi"),
    ...ACTIONS_PREVENTIVES.map((action) => radio(action.id, `${action.titre} — ${action.detail}`)),
  ].join("");
  return `<fieldset><legend>Samedi — 0 ou 1 action</legend>
    ${options}
    <p class="muted">Un technicien. Main-d'œuvre ${formatEuros(TAUX_SAMEDI_EUR_H)}/h, hors enveloppe de ${formatEuros(NIVEAU_2.budgetGlobalEur)}. Les pièces seules entrent dans le plafond de ${formatEuros(NIVEAU_2.plafondPiecesEur)} et dans l'enveloppe. Le remplacement systématique est réservé à l'usure, β &gt; 1.</p>
  </fieldset>`;
}

function rappelChoixSamedi(): string {
  if (!partie || partie.tour !== 3) return "";
  const fait = partie.arbitrages.find((item) => item.tour === 3);
  if (!fait || fait.choix === "aucune") return `<p class="muted">Samedi : aucune action préventive.</p>`;
  const action = actionParId(fait.choix);
  return `<p class="alerte">Samedi retenu : ${esc(action?.titre ?? fait.choix)}. Un technicien, hors ouverture.</p>`;
}

function ecranQuete(): string {
  if (!partie?.queteCourante) return "";
  const quete = queteParId(partie.queteCourante);
  const questions = quete.questions
    .map(
      (question, index) => `<fieldset><legend>${index + 1}. ${esc(question.enonce)}</legend>
      ${question.options
        .map(
          (option) => `<label class="ligne"><input type="radio" name="q${index}" value="${option.lettre}" required>
          <span>${option.lettre}. ${esc(option.texte)}</span></label>`,
        )
        .join("")}</fieldset>`,
    )
    .join("");
  return `<section class="carte"><h2>Quête ${esc(quete.titre)}</h2>
    <p>${quete.facultative ? "Quête facultative. Sans elle, la réparation active de SOU-M1 prend +50 %. L'intervention reste possible." : "Deux réponses justes sur deux déverrouillent l'outil. Sinon il reste verrouillé : l'intervention interne est interdite, sans malus. La sous-traitance n'a pas besoin de la quête."}</p>
    <p class="muted">Une quête par semaine, environ une minute. Pas de chrono bloquant.</p>
    <form data-form="n2-quete">${questions}
      <div class="actions">
        <button type="submit">Valider les deux réponses</button>
        <button type="button" class="secondaire" data-action="passer-quete">Laisser l'outil verrouillé</button>
      </div>
    </form></section>`;
}

function ecranEvenements(): string {
  if (!partie) return "";
  const suite = partie.suite === "intervenir" ? "Décider de l'intervention" : "Passer au bilan";
  const quete = partie.derniereQuete;
  const detail = quete
    ? `<p class="${quete.reussie ? "ok" : "alerte"}">${quete.reussie ? `${esc(quete.outil)} déverrouillé.` : `${esc(quete.outil)} reste verrouillé. Réponses justes : ${quete.bonnes.join(" puis ")}.`}</p>`
    : "";
  const visite = carteVisiteClient(partie.seed, partie.tour, NIVEAU_2.nbTours, 2);
  const carte = visite
    ? `<figure><img src="${esc(urlPublic(visite.image))}" alt="" width="160" height="200"><figcaption><strong>${esc(visite.nom)}</strong></figcaption></figure>`
    : "";
  return `<section class="carte"><h2>Semaine ${partie.tour}</h2>
    ${carte}
    ${detail}
    ${partie.panne ? htmlIllustrationPanne(partie.panne.modeId, partie.panne.eqId, partie.panne.diagnostic) : ""}
    <ul class="recit">${partie.recit
      .filter((ligne) => ligne.tour === partie!.tour)
      .map((ligne) => `<li>${esc(ligne.texte)}</li>`)
      .join("")}</ul>
    <div class="actions"><button type="button" data-action="lire">${suite}</button></div>
  </section>`;
}

function ecranDiagnostic(): string {
  if (!partie?.panne) return "";
  const panne = partie.panne;
  const diagnostic = panne.diagnostic;
  if (!diagnostic || diagnostic.etape === "resolu") return "";
  const fiche = ficheDiagnostic(panne.modeId);
  const negatif = diagnostic.erreur && !(diagnostic.message ?? "").startsWith("Famille juste");
  const message = diagnostic.message ? `<p class="${negatif ? "alerte" : "ok"}">${esc(diagnostic.message)}</p>` : "";
  const corps = diagnostic.etape === "famille" ? radiosFamille() : radiosMode(panne);
  return `<section class="carte"><h2>Diagnostic · ${esc(nom(panne.eqId))}</h2>
    ${htmlIllustrationPanne(panne.modeId, panne.eqId, diagnostic)}
    <p>${esc(libelleHoraire(panne.heure, heuresParSemaine()))}. La ligne est arrêtée. Le code de mode n'est pas affiché : pars des symptômes.</p>
    <p><strong>${esc(fiche.symptomes)}</strong></p>
    <form data-form="n2-diagnostic">
      ${corps}
      ${message}
      <p class="muted">Une erreur, sur la famille ou sur le mode, ajoute ${formatHeures(PENALITE_DIAGNOSTIC_H)} de détection pour cette panne, pas davantage. La réparation active et la note ne changent pas. La première erreur explique, la deuxième donne le diagnostic.</p>
      <div class="actions"><button type="submit">Vérifier le diagnostic</button></div>
    </form>
  </section>`;
}

function radiosFamille(): string {
  return `<fieldset><legend>Famille</legend>
    ${radioDiagnostic("famille", "mecanique", "Mécanique")}
    ${radioDiagnostic("famille", "electrique", "Électricité")}
  </fieldset>`;
}

function radiosMode(panne: NonNullable<PartieN2["panne"]>): string {
  const choix = choixDiagnostic(panne.modeId, cleMelangeDiagnostic(partie?.seedLabel ?? "", panne.modeId, panne.heure));
  const lignes = choix.map((item, index) => radioDiagnostic("mode", String(index), item.texte)).join("");
  return `<fieldset><legend>Mode de défaillance</legend>
    <p class="muted">Famille retenue : ${esc(libelleFamille(ficheDiagnostic(panne.modeId).famille))}. Trois hypothèses.</p>
    ${lignes}
  </fieldset>`;
}

function radioDiagnostic(nomChamp: string, valeur: string, titre: string): string {
  return `<label class="ligne"><input type="radio" name="${nomChamp}" value="${esc(valeur)}" required><span>${esc(titre)}</span></label>`;
}

function mentionDiagnostic(diagnostic: EtatDiagnostic | null): string {
  if (!diagnostic) return "";
  if (diagnostic.erreur) {
    return `<p class="alerte">Diagnostic : +${formatHeures(PENALITE_DIAGNOSTIC_H)} sur la détection. Le temps d'arrêt et le MDT augmentent. La réparation active et la note ne changent pas.</p>`;
  }
  return `<p class="ok">Diagnostic juste du premier coup. Aucun temps ajouté.</p>`;
}

function ecranMiniDefi(): string {
  if (!partie?.panne?.defiId) return "";
  const defi = defiParId(partie.panne.defiId);
  const message = partie.panne.defiMessage
    ? `<p class="${partie.panne.defiEssais > 0 && !partie.panne.defiClos ? "alerte" : "ok"}">${esc(partie.panne.defiMessage)}</p>`
    : "";
  const choix = defi.choix
    .map(
      (item) =>
        `<label class="ligne"><input type="radio" name="reponse" value="${esc(item.id)}" required><span>${esc(item.texte)}</span></label>`,
    )
    .join("");
  const illustration = partie?.panne
    ? htmlIllustrationPanne(partie.panne.modeId, partie.panne.eqId, partie.panne.diagnostic)
    : "";
  return `<section class="carte"><h2>${esc(defi.titre)}</h2>
    ${illustration}
    <p>${esc(defi.enonce)}</p>
    <form data-form="n2-mini-defi">
      <fieldset><legend>${defi.domaine === "electrique" ? "Électricité" : "Mécanique"}</legend>${choix}</fieldset>
      ${message}
      <p class="muted">Réussi, le mini-défi fait monter la jauge. Il ne change ni la note, ni les durées. La première erreur explique, la deuxième donne la réponse.</p>
      <div class="actions"><button type="submit">Vérifier le mini-défi</button></div>
    </form>
  </section>`;
}

function bandeauAffectation(specialite: "mecanique" | "electrique", brouillonCourant: BrouillonAction): string {
  if (brouillonCourant.intervenant !== "interne") return "";
  const texte = texteAffectation(specialite, brouillonCourant.techniciens);
  if (!texte) return "";
  const classe = texte === "spécialiste" ? "ok" : "alerte";
  return `<p class="bandeau-affect ${classe}">${esc(texte)}</p>`;
}

function ecranIntervenir(): string {
  if (!partie?.panne) return "";
  if (partie.panne.diagnostic && partie.panne.diagnostic.etape !== "resolu") return ecranDiagnostic();
  if (partie.panne.defiId && !partie.panne.defiClos) return ecranMiniDefi();
  preparerBrouillon();
  const panne = partie.panne;
  const mode = usine.equipements.flatMap((eq) => eq.modes).find((item) => item.id_mode === panne.modeId);
  if (!mode) return "";
  const regle = regleDepannage(mode);
  const verrous = obligatoiresVerrouilles(mode, partie.debloques);
  const confort = confortManquant(mode, partie.debloques);
  const epi = catalogueEpi()
    .map((item) => {
      const coche = brouillon.epi.includes(item) ? "checked" : "";
      return `<label class="ligne"><input type="checkbox" name="epi" value="${esc(item)}" ${coche}> ${esc(item)}</label>`;
    })
    .join("");
  const techs = TECHNICIENS_N2.map((tech) => {
    const malade = tech.id === partie?.maladeId;
    const coche = brouillon.techniciens.includes(tech.id) ? "checked" : "";
    const specialite = tech.specialite === "electrique" ? "électricité" : "mécanique";
    return `<label class="ligne"><input type="checkbox" name="tech" value="${tech.id}" ${coche} ${malade || verrous.length > 0 ? "disabled" : ""}>
      <span>${esc(tech.prenom)} · ${specialite}${malade ? " · malade" : ""}</span></label>`;
  }).join("");
  const pieces = panne.pieces.length
    ? panne.pieces.map((piece) => `${piece.ref} × ${piece.quantite} (stock ${quantiteStockN2(partie!, piece.ref)})`).join(", ")
    : "aucune pièce";
  const choix = choixDepuis();
  const devis = choix ? devisInterventionN2(partie, choix) : null;
  const depasse = devis?.achat?.lignes.some((ligne) => ligne.depasse) ?? false;
  return `<section class="grille deux"><div class="carte">
      <h2>${panne.rechute ? "La panne revient" : "Panne"} · ${esc(panne.eqId)}</h2>
      ${htmlIllustrationPanne(panne.modeId, panne.eqId, panne.diagnostic)}
      ${panne.defiMessage ? `<p class="${panne.defiMessage.startsWith("Mini-défi réussi") ? "ok" : "alerte"}">${esc(panne.defiMessage)}</p>` : ""}
      <p><strong>${esc(mode.designation)}</strong> · ${esc(mode.id_mode)}<br>${esc(libelleHoraire(panne.heure, heuresParSemaine()))}</p>
      <p>Détection ${formatHeures(partie.panne.detection + supplementDiagnostic(partie.panne.diagnostic))} · réparation estimée ${formatHeures(panne.reparation)} · remise ${formatHeures(panne.remise)}.</p>
      ${mentionDiagnostic(partie.panne.diagnostic)}
      <p>Pièces : ${esc(pieces)}.</p>
      ${verrous.length ? `<p class="alerte">Outil obligatoire verrouillé : ${esc(verrous.join(", "))}. L'interne est interdit, y compris le dépannage. La sous-traitance reste possible.</p>` : ""}
      ${confort ? `<p class="alerte">Outil de confort absent : +50 % sur la réparation active, pas sur le dépannage.</p>` : ""}
      <p class="muted">EPI d'hygiène déjà portés : ${(usine.organisation.epi_hygiene_base ?? []).join(", ")}. Habilitation : ${esc(mode.habilitation_electrique ?? "aucune")} (information, pas un blocage au niveau 2).</p>
      <form data-form="n2-intervention">
        <fieldset><legend>EPI du mode</legend>${epi}
          ${alerteEpi(mode)}
        </fieldset>
        <fieldset><legend>Action</legend>
          ${radio("nature", "curatif", "Réparation curative")}
          ${depannageAutorise(mode) ? radio("nature", "palliatif", `Dépannage provisoire (${formatHeures(regle.duree_reparation_active_h)}, sans pièce)`) : `<p class="muted">${esc(regle.justification ?? "Dépannage provisoire interdit.")}</p>`}
        </fieldset>
        <fieldset><legend>Qui intervient ?</legend>
          ${radio("intervenant", "interne", "Interne", verrous.length > 0)}
          ${radio("intervenant", "sous_traitance", `Sous-traitance · ${formatEuros(usine.couts.sous_traitance_eur_par_h)}/h + ${formatEuros(usine.couts.sous_traitance_deplacement_eur)}`)}
          ${techs}
          ${bandeauAffectation(mode.specialite, brouillon)}
        </fieldset>
        ${panne.pieces.length && brouillon.nature === "curatif" ? blocAppro(panne.pieces[0]?.ref ?? "") : ""}
        ${brouillon.nature === "palliatif" ? `<label class="ligne"><input type="checkbox" name="curatifDiffere" ${brouillon.curatifDiffere ? "checked" : ""}> Curatif différé samedi</label>` : ""}
        ${depasse ? `<label>Montant standard de la demande (€)<input name="montant" inputmode="decimal" value="${esc(brouillon.montant)}"></label>` : ""}
        <div class="actions"><button type="submit">Confirmer l'intervention</button></div>
      </form>
    </div>
    <aside class="carte"><h3>Conséquence</h3>${texteDevis(devis)}</aside>
  </section>`;
}

function ecranBilan(): string {
  if (!partie?.bilan) return "";
  const bilan = partie.bilan;
  const fini = bilanComplet(bilan);
  const corps = `${champsHtml(bilan.champs, fini)}${qcmHtml(bilan.qcm ?? [], fini)}`;
  return `<section class="carte"><h2>Bilan de la semaine ${bilan.tour}</h2>
    ${tableauPhoto(bilan.photo, false)}
    <p class="muted">Ai et A_ligne à ±0,1 point. Ao, Do, Tp, Tq et TRS à ±0,05 point. Coût d'arrêt à ±1 €. Sans le badge, le jeu remplit l'indicateur. Avec le badge, la saisie n'est demandée qu'une fois : c'est la preuve. Ensuite la GMAO inscrit la valeur et une question de lecture remplace le calcul. Preuves et questions entrent dans les 18 points. La première erreur donne un indice, la deuxième la correction.</p>
    ${fini ? `${corps}<div class="actions"><button type="button" data-action="tour-suivant">${partie.tour >= NIVEAU_2.nbTours ? "Voir la note" : "Semaine suivante"}</button></div>` : `<form data-form="n2-saisie">${corps}<div class="actions"><button type="submit">Vérifier</button></div></form>`}
  </section>`;
}

function bilanComplet(bilan: { champs: readonly ChampCalcul[]; qcm?: readonly QcmLecture[] }): boolean {
  return bilan.champs.every((champ) => champ.resolu) && (bilan.qcm ?? []).every((question) => question.resolu);
}

function pageFin(): string {
  if (!partie) return "";
  const evaluation = evaluerNiveau2(partie);
  const score = evaluation.score;
  const etoiles = "★★★".slice(0, score.etoiles) + "☆☆☆".slice(0, 3 - score.etoiles);
  return `${bandeau()}<main class="page"><section class="carte">
    <p class="kicker">Fin de partie · niveau 2 · graine ${esc(partie.seedLabel)}</p>
    <p class="palier ${score.passage ? "oui" : "non"}">${score.passage ? "niveau réussi" : "niveau non réussi"}</p>
    <p class="etoiles">${etoiles}</p>
    <p class="note">${formatNombre(score.note20, 1)} <span style="font-size:1rem">/ 20</span></p>
    <p>Score ${formatNombre(score.total, 1)} / 100. Ao du goulot ${formatNombre(score.pointsAo, 1)} · coût ${formatNombre(score.pointsCout, 1)} · TRS ${formatNombre(score.pointsTrs, 1)} · justesse ${formatNombre(score.pointsJustesse, 1)} (calculs ${formatNombre(score.pointsCalculs, 1)}, bon ${formatNombre(score.pointsBon, 1)}, dépassement ${formatNombre(score.pointsDepassement, 1)}).</p>
    <p>TRS ${formatPourcent(evaluation.photo.trs)} ${score.objectifTrs ? "atteint" : "sous"} l'objectif de 65 %. Goulot ${score.goulotPremierCoup ? "trouvé du premier coup" : "manqué"}. Calculs justes ${formatNombre(score.justesseCalculs * 100, 0)} %.</p>
    <p class="muted">Les 18 points de calculs mêlent les preuves de saisie et les questions de lecture : 1 au premier essai juste, 0,5 au second, 0 si la correction s'affiche. Un indicateur déjà prouvé, rempli par la GMAO, ne compte pas une seconde fois. Les bons de commande restent sur 5 et les dépassements sur 2.</p>
    <div class="chiffres">
      <div class="chiffre"><b>${formatPourcent(evaluation.photo.parMachine.REM?.Ao ?? 0)}</b><span>Ao remplisseuse</span></div>
      <div class="chiffre"><b>${formatPourcent(evaluation.photo.aLigne)}</b><span>A_ligne</span></div>
      <div class="chiffre"><b>${formatPourcent(evaluation.photo.trs)}</b><span>TRS</span></div>
      <div class="chiffre"><b>${formatEuros(evaluation.coutGlobal)}</b><span>coût global noté</span></div>
      <div class="chiffre"><b>${formatEuros(partie.enveloppeEur)}</b><span>enveloppe maintenance</span></div>
      <div class="chiffre"><b>${formatEuros(partie.possessionCumulee)}</b><span>possession, hors note</span></div>
    </div>
    <p class="muted">L'export CSV reste disponible. La note garde la meilleure des deux premières tentatives.</p>
    ${ligneSynthese()}
    ${statutScore ? `<p class="muted">${esc(statutScore)}</p>` : ""}
    ${carte && partie ? htmlCarte(partie.pseudo, partie.formations, partie.competences, partie.debloques) : ""}
    <div class="actions">
      <button type="button" data-action="export-n2">Exporter le CSV</button>
      <button type="button" class="secondaire" data-action="rejouer-n2">Rejouer cette graine</button>
      <button type="button" class="secondaire" data-action="accueil">Autre partie</button>
    </div>
  </section></main>`;
}

function pageExercice(): string {
  if (!exercice) return "";
  const photo = exercice.photo;
  const fini = exercice.champs.every((champ) => champ.resolu);
  const credit = exercice.champs.reduce((somme, champ) => somme + creditCalcul(champ), 0);
  return `${bandeau()}<main class="page"><section class="carte">
    <h2>Exercice — ligne, 10 semaines</h2>
    <p>Corrigé d'atelier inchangé. Tr = ${formatHeures(EXERCICE_LIGNE.tr)}. Changements de format : ${formatHeures(EXERCICE_LIGNE.changementsFormatH)}. Production réalisée ${formatNombre(EXERCICE_LIGNE.productionRealisee, 0)} bouteilles, bonnes ${formatNombre(EXERCICE_LIGNE.productionBonne, 0)}. Cadence du goulot ${formatNombre(EXERCICE_LIGNE.cadence, 0)} b/h. Tf = Tr − ΣTA − changements de format.</p>
    ${tableauPhoto(photo, true)}
    <p class="muted">Ai et A_ligne à ±0,1 point (la valeur exacte et l'arrondi au dixième passent). Ao, Do, Tp, Tq et TRS à ±0,05 point. A_ligne attendue 80 %, TRS 66,15 %.</p>
    ${fini ? `<p class="ok">${formatNombre(credit, 1)} / ${exercice.champs.length} au barème des essais.</p>${champsHtml(exercice.champs, true)}` : `<form data-form="n2-exercice">${champsHtml(exercice.champs, false)}<div class="actions"><button type="submit">Vérifier</button></div></form>`}
    <div class="actions"><button type="button" class="secondaire" data-action="accueil">Retour</button></div>
    ${carte && partie ? htmlCarte(partie.pseudo, partie.formations, partie.competences, partie.debloques) : ""}
  </section></main>`;
}

function tableauPhoto(photo: PhotoLigne, exerciceAtelier: boolean): string {
  const lignes = ORDRE_LIGNE.map((id) => {
    const ind = photo.parMachine[id];
    if (!ind) return "";
    return `<tr><td>${esc(nom(id))}</td><td class="num">${ind.N}</td><td class="num">${formatNombre(ind.sommeTA, 2)}</td><td class="num">${formatNombre(ind.sommeReparation, 2)}</td></tr>`;
  }).join("");
  return `<div class="table-wrap"><table>
    <thead><tr><th>Machine</th><th class="num">N</th><th class="num">ΣTA (h)</th><th class="num">Σ réparations (h)</th></tr></thead>
    <tbody>${lignes}</tbody>
  </table></div>
  <p>Tr = ${formatHeures(photo.tr)}. ΣTA des machines = ${formatHeures(photo.sommeTA)}. ${exerciceAtelier ? `Changements de format = ${formatHeures(EXERCICE_LIGNE.changementsFormatH)}.` : `Coupure électrique = ${formatHeures(photo.heuresCoupure)}.`} Heures d'arrêt facturées ${formatHeures(photo.heuresArretLigne)} × ${formatEuros(usine.couts.penalite_arret_goulot_eur_par_h)}.</p>
  <p>Production ${formatNombre(photo.produites, 0)} bouteilles, dont ${formatNombre(photo.bonnes, 0)} bonnes. Rebuts ${formatNombre(photo.rebuts, 0)}.</p>`;
}

function qcmHtml(questions: readonly QcmLecture[], figes: boolean): string {
  if (questions.length === 0) return "";
  const blocs = questions
    .map((question) => {
      const message = question.dernierMessage
        ? `<p class="${question.correctionAffichee ? "alerte" : question.resolu ? "ok" : "alerte"}">${esc(question.dernierMessage)}</p>`
        : "";
      if (figes || question.resolu) {
        return `<div class="qcm-item"><p><strong>${esc(question.enonce)}</strong></p>${message}</div>`;
      }
      const choix = question.choix
        .map(
          (item) =>
            `<label class="ligne"><input type="radio" name="qcm-${esc(question.id)}" value="${esc(item.id)}" required><span>${esc(item.texte)}</span></label>`,
        )
        .join("");
      return `<fieldset class="qcm-item"><legend>${esc(question.enonce)}</legend>${choix}${message}</fieldset>`;
    })
    .join("");
  return `<div class="qcm-lecture"><h3>Questions de lecture</h3><p class="muted">La preuve est déjà faite. Une seule réponse.</p>${blocs}</div>`;
}

function champsHtml(champs: readonly ChampCalcul[], figes: boolean): string {
  return champs
    .map((champ) => {
      if (champ.gmaoAuto) {
        return `<div class="champ champ-gmao"><strong>${esc(champ.libelle)}</strong><p>${esc(valeurChamp(champ))}</p><p class="champ-gmao-mention">${esc(MENTION_PREUVE_GMAO)}</p></div>`;
      }
      if (champ.rempliParLeJeu) {
        return `<div class="champ champ-jeu"><strong>${esc(champ.libelle)}</strong><p>${esc(valeurChamp(champ))}</p><p class="champ-jeu-mention">Rempli par le jeu</p></div>`;
      }
      const message = champ.dernierMessage ? `<p class="${champ.correctionAffichee ? "alerte" : champ.resolu ? "ok" : "alerte"}">${esc(champ.dernierMessage)}</p>` : "";
      if (figes || champ.resolu) return `<div class="champ"><strong>${esc(champ.libelle)}</strong>${message}</div>`;
      return `<div class="champ"><label>${esc(champ.libelle)}<input name="${esc(champ.id)}" inputmode="decimal" autocomplete="off"></label>${message}</div>`;
    })
    .join("");
}

function valeurChamp(champ: ChampCalcul): string {
  if (champ.id === "cout-arret") return formatEuros(champ.attendu);
  return formatPourcent(champ.attendu);
}

function magasinHtml(): string {
  const etat: EtatStockInventaire = partie
    ? {
        stocks: new Map(usine.pieces.map((piece) => [piece.ref, quantiteStockN2(partie!, piece.ref)])),
        commandes: new Map(usine.pieces.map((piece) => [piece.ref, quantiteEnCommandeN2(partie!, piece.ref)])),
      }
    : { stocks: new Map(), commandes: new Map() };
  const outils = (usine.outillages ?? [])
    .map((outil) => {
      if (outil.id_outil === "O-VIB") return `<li>${esc(outil.designation)} — hors niveau 2</li>`;
      const quete = ["O-DYN", "O-ETAL", "O-VAT", "O-CONS", "O-PALAN", "O-MULTI"].includes(outil.id_outil);
      const ouvert = !quete || partie?.debloques.includes(outil.id_outil);
      const mention = !quete ? "disponible" : ouvert ? "déverrouillé" : outil.id_outil === "O-MULTI" ? "quête facultative, sinon +50 % sur SOU-M1" : "verrouillé tant que la quête n'est pas réussie";
      return `<li><strong>${esc(outil.designation)}</strong> (${esc(outil.id_outil)}) — ${mention}</li>`;
    })
    .join("");
  return `<div class="inventaire-fond"><div class="inventaire-panneau" role="dialog">
    <div class="inventaire-entete"><h2>Inventaire</h2><button type="button" data-action="fermer-inventaire">Fermer</button></div>
    <h3>Pièces</h3>
    ${htmlPieces(lignesPieces(usine, etat, 2), partie !== null)}
    <h3>Outillage</h3><ul>${outils}</ul>
    <h3>EPI d'hygiène</h3><p>${esc((usine.organisation.epi_hygiene_base ?? []).join(", "))}.</p>
  </div></div>`;
}

function ajouterLigne(form: HTMLFormElement): void {
  const data = new FormData(form);
  const preventif = String(data.get("preventif") ?? "");
  if (preventif) preventifBrouillon = preventif;
  saisieRef = String(data.get("ref") ?? "").trim().toUpperCase();
  saisieQte = String(data.get("qte") ?? "1");
  saisieDelai = data.get("delai") === "express" ? "express" : "standard";
  const qte = Number(saisieQte);
  if (!usine.pieces.some((piece) => piece.ref === saisieRef)) {
    flash = "Référence inconnue. Exemple : P-REM-01.";
    return;
  }
  if (!Number.isInteger(qte) || qte < 1 || qte > 20) {
    flash = "Quantité : entier de 1 à 20.";
    return;
  }
  flash = "";
  brouillonLignes.push({ ref: saisieRef, qte, delai: saisieDelai });
  memoriserMontants(data);
}

function demandesDepuis(data: FormData): DemandeDepassement[] {
  memoriserMontants(data);
  if (!partie) return [];
  const apercu = preparerBon(partie.cumulPiecesEur, brouillonLignes, []);
  const demandes: DemandeDepassement[] = [];
  for (const ligne of apercu.lignes) {
    if (!ligne.depasse) continue;
    const brut = montantsDemande[cleDemande(ligne)] ?? "";
    if (brut.trim() === "") continue;
    const montant = Number(brut.replace(",", "."));
    if (!Number.isFinite(montant)) continue;
    demandes.push({ ref: ligne.ref, qte: ligne.qte, montant });
  }
  return demandes;
}

function demandesCourantes(): DemandeDepassement[] {
  return Object.entries(montantsDemande).flatMap(([cle, brut]) => {
    const [ref, qteTexte] = cle.split("@");
    const montant = Number(brut.replace(",", "."));
    const qte = Number(qteTexte);
    if (!ref || !Number.isFinite(montant) || !Number.isInteger(qte)) return [];
    return [{ ref, qte, montant }];
  });
}

function memoriserMontants(data: FormData): void {
  for (const ligne of brouillonLignes) {
    const valeur = data.get(`montant-${ligne.ref}-${ligne.qte}`);
    if (valeur !== null) montantsDemande[cleDemande(ligne)] = String(valeur);
  }
}

function cleDemande(ligne: { ref: string; qte: number }): string {
  return `${ligne.ref}@${ligne.qte}`;
}

function rappelPreventif(): string {
  if (!partie) return "";
  const politique = usine.politique_initiale.find((item) => item.id_mode === "REM-M1");
  if (!politique) return "";
  if (partie.tour % politique.periode_semaines === 0) {
    return `<p class="alerte">Samedi : ${esc(politique.action)}, si le kit est en stock. Hors ouverture.</p>`;
  }
  return "";
}

function preparerBrouillon(): void {
  if (!partie?.panne) return;
  const cle = `${partie.tour}-${partie.panne.modeId}-${partie.panne.heure}`;
  if (cle === panneCle) return;
  panneCle = cle;
  brouillon = brouillonVierge();
  if (partie && obligatoiresVerrouilles(ficheModeUi(partie.panne.modeId), partie.debloques).length > 0) {
    brouillon.intervenant = "sous_traitance";
  }
}

function lireBrouillon(data: FormData): void {
  const nature = data.get("nature");
  const intervenant = data.get("intervenant");
  const appro = data.get("approvisionnement");
  brouillon = {
    nature: nature === "palliatif" ? "palliatif" : "curatif",
    intervenant: intervenant === "sous_traitance" ? "sous_traitance" : "interne",
    approvisionnement: appro === "stock" || appro === "express" || appro === "standard" ? appro : "",
    curatifDiffere: data.get("curatifDiffere") === "on",
    techniciens: data.getAll("tech").map(String),
    epi: data.getAll("epi").map(String),
    montant: String(data.get("montant") ?? brouillon.montant),
  };
}

function choixDepuis(): ChoixN2 | null {
  if (!partie?.panne) return null;
  if (brouillon.nature === "curatif" && partie.panne.pieces.length > 0 && !brouillon.approvisionnement) return null;
  const lignes: LigneAchat[] =
    brouillon.approvisionnement === "express" || brouillon.approvisionnement === "standard"
      ? partie.panne.pieces.map((piece) => ({ ref: piece.ref, qte: piece.quantite, delai: brouillon.approvisionnement as "express" | "standard" }))
      : [];
  const montant = Number(brouillon.montant.replace(",", "."));
  const demandes: DemandeDepassement[] =
    Number.isFinite(montant) && brouillon.montant.trim() !== ""
      ? lignes.map((ligne) => ({ ref: ligne.ref, qte: ligne.qte, montant }))
      : [];
  return {
    nature: brouillon.nature,
    intervenant: brouillon.intervenant,
    approvisionnement: brouillon.approvisionnement || "stock",
    curatifDiffere: brouillon.curatifDiffere,
    techniciens: brouillon.techniciens,
    epi: brouillon.epi,
    demandes,
  };
}

function blocAppro(ref: string): string {
  const piece = usine.pieces.find((item) => item.ref === ref);
  const express = piece ? formatHeures( (piece.delai_express_semaines ?? 0) * heuresParSemaine()) : "";
  const standard = piece ? `${piece.delai_semaines} sem.` : "";
  return `<fieldset><legend>Pièce</legend>
    ${radio("approvisionnement", "stock", "Magasin · attente 0,25 h")}
    ${radio("approvisionnement", "express", `Express · ${express}, +50 %`)}
    ${radio("approvisionnement", "standard", `Standard · ${standard}, retard possible`)}
  </fieldset>`;
}

function texteDevis(devis: ReturnType<typeof devisInterventionN2> | null): string {
  if (!devis) return `<p class="muted">Choisis l'action et la pièce pour chiffrer.</p>`;
  if (devis.erreur) return `<p class="alerte">${esc(devis.erreur)}</p>`;
  if (!devis.cout) return "";
  return `<p>Arrêt ${formatHeures(devis.cout.ta)}. ${devis.horsSpecialite ? "Hors spécialité. " : ""}${devis.confort ? "Confort absent. " : ""}</p>
    <p>Direct ${formatEuros(devis.cout.coutDirect)} · arrêt ${formatEuros(devis.cout.coutArret)}</p>
    <p><strong>${formatEuros(devis.cout.coutTotal)}</strong></p>
    ${devis.achat && devis.achat.passation > 0 ? `<p class="muted">Passation ${formatEuros(devis.achat.passation)} dans l'enveloppe, pas dans le plafond pièces.</p>` : ""}`;
}

function radio(nom: string, valeur: string, titre: string, desactive = false): string {
  const courant = (brouillon as unknown as Record<string, string>)[nom];
  return `<label class="ligne"><input type="radio" name="${nom}" value="${valeur}" ${courant === valeur && !desactive ? "checked" : ""} ${desactive ? "disabled" : ""}><span>${titre}</span></label>`;
}

function ficheModeUi(modeId: string) {
  const mode = usine.equipements.flatMap((eq) => eq.modes).find((item) => item.id_mode === modeId);
  if (!mode) throw new Error(modeId);
  return mode;
}

function brouillonVierge(): BrouillonAction {
  return { nature: "curatif", intervenant: "interne", approvisionnement: "", curatifDiffere: false, techniciens: [], epi: [], montant: "" };
}

function telecharger(): void {
  if (!partie) return;
  const evaluation = evaluerNiveau2(partie);
  const detail = detailNiveau2(evaluation.score, evaluation.photo.trs, evaluation.coutGlobal, evaluation.coutReference);
  const lignes = [
    "type;tour;equipement;mode;arret_h;direct;indirect;total",
    ["synthese", "", "", "score", evaluation.score.total, "", "", ""].join(";"),
    ["synthese", "", "", "note_sur_20", detail.note20, "", "", ""].join(";"),
    ["synthese", "", "", "points_ao", detail.pointsAo, "", "", ""].join(";"),
    ["synthese", "", "", "points_cout", detail.pointsCout, "", "", ""].join(";"),
    ["synthese", "", "", "points_trs", detail.pointsTrs, "", "", ""].join(";"),
    ["synthese", "", "", "points_calculs", detail.pointsCalculs, "", "", ""].join(";"),
    ["synthese", "", "", "points_bons", detail.pointsBons, "", "", ""].join(";"),
    ["synthese", "", "", "points_depassement", detail.pointsDepassement, "", "", ""].join(";"),
    ["synthese", "", "", "trs_pct", detail.trsPct, "", "", ""].join(";"),
    ["synthese", "", "", "cout_global", detail.coutGlobal, "", "", ""].join(";"),
    ["synthese", "", "", "cout_reference", detail.coutReference, "", "", ""].join(";"),
  ];
  for (const ev of partie.evenements) {
    lignes.push([ev.type_maintenance, ev.tour, ev.id_equipement, ev.id_mode_defaillance, ev.duree_arret_totale_h, ev.cout_direct_eur, ev.cout_indirect_eur, ev.cout_total_eur].join(";"));
  }
  const blob = new Blob([lignes.join("\n")], { type: "text/csv;charset=utf-8" });
  const lien = document.createElement("a");
  lien.href = URL.createObjectURL(blob);
  lien.download = `niveau2-${partie.pseudo || "partie"}-${partie.seedLabel}.csv`;
  lien.click();
  URL.revokeObjectURL(lien.href);
}

function sauver(): void {
  if (!partie) return;
  try {
    localStorage.setItem(CLE, JSON.stringify(partie));
  } catch {
    /* navigation privée */
  }
}

export function lireSauvegardeNiveau2(): { pseudo: string; seedLabel: string; tour: number; phase: string } | null {
  const lu = lireSauvegarde();
  if (!lu) return null;
  return { pseudo: lu.pseudo, seedLabel: lu.seedLabel, tour: lu.tour, phase: lu.phase };
}

function lireSauvegarde(): PartieN2 | null {
  try {
    const brut = localStorage.getItem(CLE);
    if (!brut) return null;
    const lu = JSON.parse(brut) as PartieN2;
    if (lu.niveau !== 2 || lu.version !== 1 || !lu.seedLabel || !lu.phase) return null;
    return restaurerPartieN2(lu);
  } catch {
    return null;
  }
}

function alerteEpi(mode: NonNullable<ReturnType<typeof modeDe>>): string {
  if (brouillon.epi.length === 0 || epiComplet(mode, brouillon.epi)) return "";
  const attendu = new Set(epiAttendu(mode));
  const saisi = new Set(brouillon.epi);
  const manque = [...attendu].filter((item) => !saisi.has(item));
  const trop = [...saisi].filter((item) => !attendu.has(item));
  const morceaux = [
    manque.length ? `Il manque : ${manque.join(", ")}.` : "",
    trop.length ? `En trop : ${trop.join(", ")}.` : "",
  ].filter(Boolean);
  return `<p class="alerte">${esc(morceaux.join(" ") || "Le choix d'EPI ne correspond pas au mode.")}</p>`;
}

function modeDe(id: string) {
  return usine.equipements.flatMap((eq) => eq.modes).find((item) => item.id_mode === id);
}

function envoyerScore(): void {
  if (!partie || partie.phase !== "termine") return;
  const stockage = stockageNavigateur();
  const id = localStorage.getItem(CLE_ID) || crypto.randomUUID();
  if (!pseudoValide(partie.pseudo)) {
    statutScore = "Score non envoyé : le prénom ne convient pas.";
    return;
  }
  if (dejaEnvoye(stockage, id)) {
    statutScore = messageApresEnvoi("envoye", URL_ENVOI_SCORES);
    return;
  }
  const evaluation = evaluerNiveau2(partie);
  const ao = nombreEnvoi(evaluation.photo.parMachine[idGoulot()]?.Ao ?? 0);
  const total = nombreEnvoi(evaluation.score.total);
  const pct = nombreEnvoi(evaluation.score.justesseCalculs * 100);
  const badges = colonnesBadgesPrevu(partie.formations?.badges ?? []);
  if (ao === null || total === null || pct === null) {
    statutScore = "Score non envoyé : valeur hors barème.";
    return;
  }
  const ligne: LigneResultat = {
    id,
    pseudo: normaliserPseudo(partie.pseudo),
    seed: partie.seedLabel.trim(),
    niveau: 2,
    score: total,
    ao,
    etoiles: evaluation.score.etoiles,
    pctCalculsJustes: pct,
    versionJeu: versionCourante(),
    badgesObtenus: badges.badgesObtenus,
    nbBadges: badges.nombreBadges,
    detail: detailNiveau2(evaluation.score, evaluation.photo.trs, evaluation.coutGlobal, evaluation.coutReference),
    oublisConsignation: "",
    ruptureCritique: "",
    oVibAchete: "",
  };
  if (!ligneValide(ligne)) {
    statutScore = "Score non envoyé : la ligne a été refusée.";
    return;
  }
  statutScore = urlEnvoiUtilisable(URL_ENVOI_SCORES) ? "Envoi du score…" : messageApresEnvoi("en_attente", URL_ENVOI_SCORES);
  void deposerResultat(ligne, clientFeuille(), stockage)
    .then((statut) => {
      statutScore = messageApresEnvoi(statut, URL_ENVOI_SCORES);
      redessiner();
    })
    .catch(() => {
      statutScore = messageApresEnvoi("en_attente", URL_ENVOI_SCORES);
      redessiner();
    });
}

function ligneSynthese(): string {
  if (!partie) return "";
  const fait = partie.arbitrages.find((item) => item.id === "synthese");
  const tache = tacheDuTour(8);
  const choix = tache?.choix.find((item) => item.id === fait?.choix);
  if (!choix) return "";
  return `<p>Décision de synthèse : ${esc(choix.texte)}</p>`;
}

function nom(id: string): string {
  const designation = usine.equipements.find((eq) => eq.id_equipement === id)?.designation ?? id;
  return designation.split(/[\s(]/)[0] || id;
}

function esc(valeur: string): string {
  return valeur.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] ?? c);
}
