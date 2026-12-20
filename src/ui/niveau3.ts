import { formatEuros, formatHeures, formatNombre, formatPourcent, libelleHoraire } from "../sim/format";
import { ORDRE_LIGNE } from "../sim/ligne-n2";
import { ABSORPTION_H, type PhotoLigneN3 } from "../sim/ligne-n3";
import {
  catalogueEpi,
  demandesPourPlafond,
  epiAttendu,
  epiComplet,
  preparerBon,
  type DemandeDepassement,
  type LigneAchat,
} from "../sim/niveau2-regles";
import { NIVEAU_3, TECHNICIENS_N3, prixOutilVibratoire } from "../sim/niveau3-regles";
import {
  appliquerNiveau3,
  demarrerNiveau3,
  evaluerNiveau3,
  photoPartieN3,
  quantiteEnCommandeN3,
  type ChoixN3,
  type DecisionN3,
  type PartieN3,
} from "../sim/partie-niveau3";
import {
  ORDRE_ETAPES,
  etapesPourType,
  interventionAutorisee,
  malusSecurite,
  prochaineEtape,
  type IdEtapeConsignation,
} from "../sim/consignation-n3";
import {
  choixDiagnostic,
  cleMelangeDiagnostic,
  ficheDiagnostic,
  libelleFamille,
  supplementDiagnostic,
  PENALITE_DIAGNOSTIC_H,
  type FamilleDiagnostic,
} from "../sim/diagnostic-n2";
import {
  exerciceAtelierN3,
  type IdFormationN3,
  type QuestionLectureN3,
} from "../sim/formations-n3";
import {
  PIECES_CRITIQUES_N3,
  alertePointCommande,
  coutPossessionSemaineN3,
  estPieceCritiqueN3,
  indicateurCritiquesN3,
  pointCommandePiece,
  quantiteStockN3,
} from "../sim/stock-n3";
import {
  COUT_MO_SAMEDI_REM_M3,
  INTERVENTION_REM_M3_H_HOMME,
  RONDE_VIB_H,
  SEUIL_ALERTE_MM_S,
  SEUIL_CRITIQUE_MM_S,
  coutInterventionProgrammeeRemM3,
  niveauVibratoire,
  vitesseSemaine,
} from "../sim/vibratoire-n3";
import { ACTIONS_PREVENTIVES, TAUX_SAMEDI_EUR_H } from "../sim/variete-n2";
import { tacheN3DuTour } from "../sim/variete-n3";
import { depannageAutorise, heuresParSemaine, modeQuelconque, pieceParRef, regleDepannage, usine } from "../sim/usine";
import { graineDepuisTexte, suivant } from "../sim/prng";
import { URL_ENVOI_SCORES } from "../online/config";
import { resultatDepuisPartieN3 } from "../online/depuis-partie-n3";
import { deposerResultat } from "../online/envoi";
import { clientFeuille, messageApresEnvoi, urlEnvoiUtilisable } from "../online/feuille";
import { dejaEnvoye } from "../online/file";
import { stockageNavigateur } from "../online/stockage";
import { htmlPieces, lignesPieces, type EtatStockInventaire } from "./inventaire";
import { htmlCarteN3 } from "./carte-joueur-n3";
import { htmlCourbeVibratoire } from "./courbe-vib";
import { htmlIllustrationPanne } from "./illustration-panne";
import {
  annonceFormationN3,
  clicFormationN3,
  htmlFormationN3,
  ouvrirRevisionN3,
  preparerFormationN3,
  reinitialiserSessionFormationN3,
  sessionFormationN3,
  soumettreFormationN3,
} from "./formation-n3";

const CLE = "jeu-maintenance-bts-niveau3";
const CLE_ID = "jeu-maintenance-bts-id-niveau3";

type Surface = "off" | "partie";

interface BrouillonAction {
  nature: "palliatif" | "curatif";
  intervenant: "interne" | "sous_traitance";
  approvisionnement: "" | "stock" | "express" | "standard";
  techniciens: string[];
  epi: string[];
  montant: string;
}

let surface: Surface = "off";
let partie: PartieN3 | null = null;
let flash = "";
let brouillonLignes: LigneAchat[] = [];
let preventifBrouillon = "aucune";
let saisieRef = "";
let saisieQte = "1";
let saisieDelai: "standard" | "express" = "standard";
let montantsDemande: Record<string, string> = {};
let pcBrouillon: Record<string, number> = {};
let oVibCoche = true;
let rondeCoche = true;
let interventionRemM3Brouillon: "samedi" | "samedi_dimanche" | "sous_traitance" | "attendre" = "attendre";
let brouillon: BrouillonAction = brouillonVierge();
let panneCle = "";
let magasin = false;
let carte = false;
let formationsReporteesTour = 0;
let formationsReportees = new Set<IdFormationN3>();
let statutScore = "";
let redessiner: () => void = () => undefined;

export function brancherDessinNiveau3(fn: () => void): void {
  redessiner = fn;
}

export function surfaceNiveau3(): Surface {
  return surface;
}

export function quitterNiveau3(): void {
  surface = "off";
  magasin = false;
  carte = false;
}

export function commencerNiveau3(seed: string, pseudo: string): void {
  reinitialiserSessionFormationN3();
  carte = false;
  partie = demarrerNiveau3(seed, pseudo);
  surface = "partie";
  flash = "";
  reinitialiserBrouillons();
  magasin = false;
  statutScore = "";
  localStorage.setItem(CLE_ID, crypto.randomUUID());
  sauver();
}

export function reprendreNiveau3(): boolean {
  const lu = lireSauvegarde();
  if (!lu) return false;
  reinitialiserSessionFormationN3();
  carte = false;
  partie = lu;
  surface = "partie";
  flash = "";
  reinitialiserBrouillons();
  if (partie.phase === "termine") void envoyerScore();
  return true;
}

export function sauverNiveau3SiBesoin(): void {
  if (surface === "partie") sauver();
}

export function lireSauvegardeNiveau3(): { pseudo: string; seedLabel: string; tour: number; phase: string } | null {
  const lu = lireSauvegarde();
  if (!lu) return null;
  return { pseudo: lu.pseudo, seedLabel: lu.seedLabel, tour: lu.tour, phase: lu.phase };
}

export function restaurerPartieN3(lu: PartieN3): PartieN3 {
  return structuredClone(lu);
}

export function pageNiveau3(): string {
  if (!partie) return "";
  if (partie.phase === "termine") return pageFin();
  if (formationAAfficher() || sessionFormationN3()) {
    return `${bandeau()}<main class="page">
      ${pas()}
      ${bandeauCritiques()}
      ${htmlFormationN3()}
      ${magasin ? magasinHtml() : ""}
      ${carte ? htmlCarteN3(partie.pseudo, partie.consignation, partie.formationsFaites, partie.badgePilote) : ""}
    </main>`;
  }
  const annonce = annonceFormationN3();
  return `${bandeau()}<main class="page">
    ${pas()}
    ${bandeauCritiques()}
    ${annonce ? `<p class="alerte">${esc(annonce)}</p>` : ""}
    ${flash ? `<p class="alerte rouge">${esc(flash)}</p>` : ""}
    ${tableau()}
    ${zone()}
    ${magasin ? magasinHtml() : ""}
    ${carte ? htmlCarteN3(partie.pseudo, partie.consignation, partie.formationsFaites, partie.badgePilote) : ""}
  </main>`;
}

export function clicNiveau3(bouton: HTMLElement): boolean {
  const action = bouton.dataset.action;
  const form = bouton.closest("form");
  if (action === "reprendre-n3") return reprendreNiveau3();
  if (action === "oublier-n3") {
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
  if (action === "revoir-formation-n3") {
    const id = bouton.dataset.formation ?? "";
    if (!partie || (id !== "F9" && id !== "F10" && id !== "F11") || !partie.formationsFaites.includes(id)) return true;
    carte = false;
    ouvrirRevisionN3(id);
    return true;
  }
  if (action === "accueil") {
    quitterNiveau3();
    return false;
  }
  if (!partie) return false;
  if (action === "ajouter-ligne" && form) {
    ajouterLigne(form);
    return true;
  }
  if (action === "retirer-ligne") {
    const index = Number(bouton.dataset.index);
    if (index >= 0) brouillonLignes.splice(index, 1);
    return true;
  }
  if (action === "commander-alerte") {
    const ref = bouton.dataset.ref ?? "";
    if (estPieceCritiqueN3(ref) && !brouillonLignes.some((ligne) => ligne.ref === ref)) {
      brouillonLignes.push({ ref, qte: 1, delai: "standard" });
    }
    magasin = false;
    return true;
  }
  if (action === "consignation-type") {
    const type = bouton.dataset.type;
    if (type === "electrique" || type === "les_deux") agir({ type: "consignation-type", consignation: type });
    return true;
  }
  if (action === "consignation-etape") {
    const etape = bouton.dataset.etape as IdEtapeConsignation | undefined;
    if (etape && (ORDRE_ETAPES as readonly string[]).includes(etape)) agir({ type: "consignation-etape", etape });
    return true;
  }
  if (action === "tenter-intervenir") {
    agir({
      type: "intervention",
      choix: {
        nature: "curatif",
        intervenant: "interne",
        approvisionnement: "stock",
        techniciens: ["lucas"],
        epi: [],
        demandes: [],
      },
    });
    return true;
  }
  if (
    action === "formation-n3-suite" ||
    action === "formation-n3-passer" ||
    action === "formation-n3-continuer" ||
    action === "formation-n3-fermer"
  ) {
    const enCours = sessionFormationN3();
    const effet = clicFormationN3(action);
    if (effet === "passer" && enCours && !enCours.revoir) {
      formationsReportees.add(enCours.id);
      formationsReporteesTour = partie.tour;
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
  if (action === "arbitrage-express") {
    agir({ type: "arbitrage-rupture", choix: "express" });
    return true;
  }
  if (action === "arbitrage-attendre") {
    agir({ type: "arbitrage-rupture", choix: "attendre" });
    return true;
  }
  if (action === "export-n3" && partie) {
    telecharger();
    return true;
  }
  if (action === "rejouer-n3" && partie) {
    commencerNiveau3(partie.seedLabel, partie.pseudo);
    return true;
  }
  return false;
}

export function submitNiveau3(form: HTMLFormElement): boolean {
  const kind = form.dataset.form ?? "";
  if (!kind.startsWith("n3-")) return false;
  const data = new FormData(form);
  flash = "";
  if (kind === "n3-goulot") {
    agir({ type: "goulot", equipement: String(data.get("equipement") ?? "") });
    return true;
  }
  if (kind === "n3-planning") {
    memoriserPlanning(data);
    const demandes = demandesDepuis(data);
    const pcParRef = partie && partie.tour >= 2 ? { ...pcBrouillon } : undefined;
    const intervention =
      partie && partie.tour >= 7 && !partie.vibratoire.interventionFaite ? interventionRemM3Brouillon : null;
    agir({
      type: "planning",
      commandes: brouillonLignes,
      demandes,
      preventif: partie && partie.tour >= 4 ? preventifBrouillon : null,
      acheterOVib: partie?.tour === 1 ? oVibCoche : false,
      rondeVibratoire: rondeCoche,
      interventionRemM3: intervention,
      pcParRef,
    });
    if (!partie?.erreur) {
      brouillonLignes = [];
      preventifBrouillon = "aucune";
      montantsDemande = {};
    }
    return true;
  }
  if (kind === "n3-intervention") {
    lireBrouillon(data);
    const choix = choixDepuis();
    if (!choix) {
      flash = "Choisis l'approvisionnement de la pièce.";
      return true;
    }
    agir({ type: "intervention", choix });
    return true;
  }
  if (kind === "n3-diagnostic" && partie?.panne) {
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
    const choix = choixDiagnostic(
      partie.panne.modeId,
      cleMelangeDiagnostic(partie.seedLabel, partie.panne.modeId, partie.panne.heure),
    );
    const retenu = choix[index]?.id;
    if (!retenu) {
      flash = "Choisis le mode de défaillance.";
      return true;
    }
    agir({ type: "diagnostic", mode: retenu });
    return true;
  }
  if (kind === "n3-saisie" && partie?.bilan) {
    const questions: Record<string, string> = {};
    for (const question of partie.bilan.questions) {
      if (!question.resolu) questions[question.id] = String(data.get(`q-${question.id}`) ?? "");
    }
    const atelier: Record<string, string> = {};
    if (partie.bilan.atelier && !partie.bilan.atelier.resolu) {
      for (const saisie of exerciceAtelierN3().saisies) atelier[saisie.id] = String(data.get(`atelier-${saisie.id}`) ?? "");
    }
    agir({
      type: "saisie",
      preuve: partie.bilan.preuve && !partie.bilan.preuve.resolu ? String(data.get("preuve") ?? "") : undefined,
      questions,
      atelier: partie.bilan.atelier ? atelier : undefined,
    });
    return true;
  }
  if (kind === "n3-formation" && partie) {
    const enCours = sessionFormationN3();
    const issu = soumettreFormationN3(data);
    if (issu === "faite" && enCours && !enCours.revoir) {
      agir({ type: "formation", id: enCours.id, issue: "faite" });
    }
    return true;
  }
  return true;
}

export function changeNiveau3(cible: HTMLElement): boolean {
  if (surface !== "partie" || !partie) return false;
  if (cible instanceof HTMLInputElement && cible.dataset.pc) {
    const ref = cible.dataset.pc;
    const valeur = Number(cible.value);
    if (Number.isInteger(valeur) && valeur >= 0) {
      pcBrouillon[ref] = valeur;
      const jumeau = cible.form?.querySelector<HTMLInputElement>(`[data-pc="${ref}"][data-pc-kind="${cible.dataset.pcKind === "range" ? "num" : "range"}"]`);
      if (jumeau) jumeau.value = String(valeur);
    }
    return true;
  }
  const form = cible.closest("form");
  if (form?.dataset.form === "n3-intervention") {
    lireBrouillon(new FormData(form));
    flash = "";
    return true;
  }
  if (form?.dataset.form === "n3-planning") {
    memoriserPlanning(new FormData(form));
    return true;
  }
  return false;
}

export function htmlBandeauCritiquesN3(p: PartieN3): string {
  const indicateur = indicateurCritiquesN3(p.stock, {
    pcParRef: p.pcParRef,
    surveillanceOVib: p.surveillanceOVib,
    casseRemM3: p.vibratoire.casse,
    interventionProgrammeeRemM3: p.interventionRemM3Semaine !== null && p.interventionRemM3Semaine !== "attendre",
    tour: p.tour,
  });
  const pastilles = indicateur.pieces
    .map((ligne) => {
      const titre = `${ligne.ref} · stock ${ligne.stock} · PC ${ligne.pc}`;
      return `<span class="pastille-critique ${ligne.pastille}" title="${esc(titre)}"><i></i>${esc(ligne.ref.replace("P-", ""))}</span>`;
    })
    .join("");
  return `<section class="bandeau-critiques" aria-label="${indicateur.libelle}">
    <strong>${indicateur.libelle}</strong>
    <div class="pastilles-critiques">${pastilles}</div>
    <span class="muted">vert : au-dessus du PC · orange : stock ≤ PC · rouge : rupture</span>
  </section>`;
}

export function htmlSynoptiqueN3(p: PartieN3, photo: PhotoLigneN3): string {
  const enPanne = p.panne?.eqId ?? "";
  const machines = ORDRE_LIGNE.map((id, index) => {
    const eq = usine.equipements.find((item) => item.id_equipement === id);
    const ao = photo.parMachine[id]?.Ao ?? 100;
    const tombee = id === enPanne;
    const goulot = p.goulotChoisi !== null && id === "REM";
    const reservoir =
      index < ORDRE_LIGNE.length - 1 && id !== "REM"
        ? htmlReservoir(id, photo)
        : "";
    return `<div class="machine${goulot ? " goulot" : ""}${tombee ? " arret" : ""}">
      <strong>${esc(nom(id))}</strong>
      <span>${tombee ? "en panne" : goulot ? "goulot" : "en ligne"}</span>
      <span>Ao ${formatPourcent(ao)}</span>
      <span>${formatNombre(eq?.cadence_nominale_bouteilles_par_h ?? 0, 0)} b/h</span>
    </div>${reservoir}`;
  }).join("");
  return `<div class="synoptique-n3">${machines}</div>
    <p class="muted">A_ligne ${formatPourcent(photo.aLigne)} · Ao goulot ${formatPourcent(photo.parMachine.REM?.Ao ?? 0)}. Hors remplisseuse, 10 min d'accumulation absorbent l'arrêt.</p>`;
}

export function htmlFeedbackAccumulation(photo: PhotoLigneN3): string {
  const absorbeMin = photo.sommeTaAbsorbe * 60;
  const repercuteH = photo.sommeTaRepercuteHorsRem;
  const cout = repercuteH * NIVEAU_3.penaliteArretEurParH;
  const exempleAbsorbe = absorbeMin > 0 && repercuteH < 1e-9;
  return `<aside class="carte feedback-accum">
    <h3>Absorbé / répercuté</h3>
    <p>Temps absorbé hors remplisseuse : <strong>${formatNombre(absorbeMin, 1)} min</strong>.</p>
    <p>Temps répercuté hors remplisseuse : <strong>${formatHeures(repercuteH)}</strong> × ${formatEuros(NIVEAU_3.penaliteArretEurParH)}/h = <strong>${formatEuros(cout)}</strong>.</p>
    <p class="muted">${
      exempleAbsorbe
        ? "Un arrêt de moins de 10 min hors remplisseuse est absorbé : 0 € répercuté."
        : "Au-delà de 10 min, le surplus est répercuté sur la ligne. Sur la remplisseuse, tout l'arrêt compte."
    }</p>
  </aside>`;
}

function agir(decision: DecisionN3): void {
  if (!partie) return;
  const suivante = appliquerNiveau3(partie, decision);
  if (suivante.erreur) {
    flash = suivante.erreur;
    partie = suivante;
    sauver();
    return;
  }
  flash = "";
  partie = suivante;
  sauver();
  if (partie.phase === "termine") void envoyerScore();
}

function bandeau(): string {
  const seed = partie?.seedLabel ?? "—";
  return `<header class="bandeau"><div class="bandeau-interne">
    <div class="bandeau-haut">
      <div class="bandeau-texte">
        <p class="kicker">Boissons des Calanques · ligne L1 · niveau 3</p>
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

function bandeauCritiques(): string {
  if (!partie) return "";
  return htmlBandeauCritiquesN3(partie);
}

function pas(): string {
  if (!partie) return "";
  const ordre = ["planifier", "evenements", "consignation", "intervenir", "arbitrage", "bilan"] as const;
  const libelles = ["Planifier", "Événements", "Consigner", "Intervenir", "Arbitrage", "Bilan"];
  const phase = partie.phase === "goulot" ? "planifier" : partie.phase;
  const index = ordre.indexOf(phase as (typeof ordre)[number]);
  return `<ol class="phases">${libelles
    .map((libelle, i) => `<li class="phase${index >= 0 && i === index ? " active" : index >= 0 && i < index ? " faite" : ""}">${libelle}</li>`)
    .join("")}<li class="phase">Semaine ${partie.tour} / ${NIVEAU_3.nbTours}</li></ol>`;
}

function tableau(): string {
  if (!partie) return "";
  const photo = photoPartieN3(partie, Math.max(heuresParSemaine(), partie.tour * heuresParSemaine()));
  const malade = partie.maladeId ? TECHNICIENS_N3.find((tech) => tech.id === partie?.maladeId) : null;
  const possession = coutPossessionSemaineN3(partie.stock);
  const tache = tacheN3DuTour(partie.tour);
  return `<section class="carte">
    ${tache ? `<p class="alerte"><strong>${esc(tache.titre)}</strong> — ${esc(tache.enonce)}</p>` : ""}
    ${htmlSynoptiqueN3(partie, photo)}
    ${malade ? `<p class="alerte">${esc(malade.prenom)} est malade cette semaine.</p>` : ""}
    <div class="chiffres" style="margin-top:12px">
      <div class="chiffre"><b>${formatEuros(partie.budget.enveloppeEur)}</b><span>enveloppe / ${formatEuros(NIVEAU_3.budgetGlobalEur)}</span></div>
      <div class="chiffre"><b>${formatEuros(partie.budget.cumulPiecesEur)}</b><span>plafond pièces / ${formatEuros(NIVEAU_3.plafondPiecesEur)}</span></div>
      <div class="chiffre"><b>${formatEuros(possession)}</b><span>possession cette semaine · 0,4 %</span></div>
      <div class="chiffre"><b>${partie.budget.oVibAchete ? "O-VIB" : "sans O-VIB"}</b><span>${partie.budget.oVibAchete ? formatEuros(partie.budget.investissementOutilEur) + " hors enveloppe" : "achat obligatoire S1"}</span></div>
    </div>
  </section>
  ${partie.phase === "bilan" ? "" : htmlFeedbackAccumulation(photo)}
  ${partie.budget.oVibAchete ? blocCourbe() : ""}`;
}

function blocCourbe(): string {
  if (!partie) return "";
  const v = vitesseSemaine(partie.vibratoire.modele, partie.tour, partie.vibratoire.origine);
  const dernier = [...partie.vibratoire.courbe].reverse().find((point) => point.valeur !== null);
  const mesure = dernier?.valeur ?? null;
  const niveau = mesure === null ? "normal" : niveauVibratoire(mesure);
  return `<section class="carte">
    <h2>Tendance REM-M3</h2>
    ${htmlCourbeVibratoire(partie.vibratoire.courbe, partie.tour)}
    <p>Seuil d'alerte ${formatNombre(SEUIL_ALERTE_MM_S, 1)} mm/s · seuil critique ${formatNombre(SEUIL_CRITIQUE_MM_S, 1)} mm/s.
      ${mesure === null ? "Pas encore de mesure." : `Dernière mesure ${formatNombre(mesure, 2)} mm/s (${niveau}).`}
      Tendance interne ${formatNombre(v, 2)} mm/s cette semaine.</p>
  </section>`;
}

function zone(): string {
  if (!partie) return "";
  if (partie.phase === "goulot") return ecranGoulot();
  if (partie.phase === "planifier") return ecranPlanning();
  if (partie.phase === "evenements") return ecranEvenements();
  if (partie.phase === "consignation") return ecranConsignation();
  if (partie.phase === "intervenir") return ecranIntervenir();
  if (partie.phase === "arbitrage") return ecranArbitrage();
  return ecranBilan();
}

function ecranGoulot(): string {
  const choix = ORDRE_LIGNE.map((id) => {
    const eq = usine.equipements.find((item) => item.id_equipement === id);
    return `<label class="ligne"><input type="radio" name="equipement" value="${id}" required>
      <span><strong>${esc(nom(id))}</strong><br><span class="muted">${formatNombre(eq?.cadence_nominale_bouteilles_par_h ?? 0, 0)} bouteilles/h</span></span></label>`;
  }).join("");
  return `<section class="carte"><h2>Désigner le goulot</h2>
    <p>Un seul essai, d'après les cadences.</p>
    <form data-form="n3-goulot">${choix}
      <div class="actions"><button type="submit">Valider le goulot</button></div>
    </form></section>`;
}

function ecranPlanning(): string {
  if (!partie) return "";
  preparerPc();
  const options = usine.pieces
    .map((piece) => `<option value="${esc(piece.ref)}">${esc(piece.ref)} — ${esc(piece.designation)}</option>`)
    .join("");
  const apercu = preparerBon(partie.budget.cumulPiecesEur, brouillonLignes, demandesCourantes());
  const lignes = brouillonLignes
    .map((ligne, index) => {
      const resolue = apercu.lignes[index];
      const piece = pieceParRef(ligne.ref);
      const alerte = resolue?.depasse
        ? `<p class="alerte">Plafond pièces dépassé. Demande de dépassement : montant au tarif standard.</p>
        <label>Montant standard (€)<input name="montant-${esc(ligne.ref)}-${ligne.qte}" inputmode="decimal" value="${esc(montantsDemande[cleDemande(ligne)] ?? "")}"></label>`
        : "";
      return `<li><strong>${esc(ligne.ref)}</strong> × ${ligne.qte} · ${ligne.delai === "express" ? "express" : "standard"} · ${formatEuros(piece.prix_unitaire_eur)}
        <button type="button" class="secondaire" data-action="retirer-ligne" data-index="${index}">Retirer</button>
        ${alerte}</li>`;
    })
    .join("");
  return `<section class="carte"><h2>Planifier la semaine ${partie.tour}</h2>
    ${blocInventaireCritiques()}
    ${blocAlertesPc()}
    <h3>Bon de commande</h3>
    <p>Pas de commande automatique au niveau 3. L'alerte est visuelle dès que le stock est ≤ PC.</p>
    <form data-form="n3-planning">
      ${blocOVib()}
      ${partie.tour >= 2 ? blocPc() : `<p class="muted">Les points de commande se règlent à partir de la semaine 2, après F9. La GMAO affichera c, D et R.</p>`}
      <div class="grille-saisie">
        <label>Référence<input name="ref" list="refs-n3" value="${esc(saisieRef)}" autocomplete="off"></label>
        <datalist id="refs-n3">${options}</datalist>
        <label>Quantité<input name="qte" inputmode="numeric" value="${esc(saisieQte)}"></label>
        <label>Délai<select name="delai">
          <option value="standard" ${saisieDelai === "standard" ? "selected" : ""}>Standard</option>
          <option value="express" ${saisieDelai === "express" ? "selected" : ""}>Express (+${formatNombre(usine.couts.majoration_express_pct, 0)} %)</option>
        </select></label>
      </div>
      <div class="actions"><button type="button" class="secondaire" data-action="ajouter-ligne">Ajouter la ligne</button></div>
      ${lignes ? `<ul class="recit">${lignes}</ul>` : `<p class="muted">Aucune ligne pour l'instant. Un bon vide est possible.</p>`}
      <p class="muted">Pièces au tarif standard dans le plafond de ${formatEuros(NIVEAU_3.plafondPiecesEur)}, hors P-REM-04 et hors O-VIB. Enveloppe courante ${formatEuros(NIVEAU_3.budgetGlobalEur)}.</p>
      ${blocRonde()}
      ${blocInterventionRemM3()}
      ${blocPreventifSamedi()}
      <div class="actions"><button type="submit">Valider le planning et lancer la semaine</button></div>
    </form>
  </section>`;
}

function blocOVib(): string {
  if (!partie) return "";
  if (partie.budget.oVibAchete) {
    return `<p class="ok">O-VIB acheté : ${formatEuros(prixOutilVibratoire())}, hors enveloppe de ${formatEuros(NIVEAU_3.budgetGlobalEur)}, inclus dans le coût global.</p>`;
  }
  if (partie.tour !== 1) return `<p class="alerte rouge">O-VIB manquant. L'achat était obligatoire en semaine 1.</p>`;
  return `<label class="ligne"><input type="checkbox" name="ovib" ${oVibCoche ? "checked" : ""}>
    <span><strong>Acheter O-VIB — ${formatEuros(prixOutilVibratoire())}</strong><br>
    <span class="muted">Obligatoire dès la semaine 1. Investissement outillage hors enveloppe courante, inclus dans le coût global.</span></span></label>`;
}

function blocInventaireCritiques(): string {
  if (!partie) return "";
  const lignes = PIECES_CRITIQUES_N3.map((ref) => {
    const piece = pieceParRef(ref);
    const stock = quantiteStockN3(partie!.stock, ref);
    const encours = quantiteEnCommandeN3(partie!, ref);
    return `<tr>
      <td><strong>${esc(ref)}</strong><br><span class="muted">${esc(piece.designation)}</span></td>
      <td class="num">${stock}</td>
      <td class="num">${encours}</td>
      <td class="num">${formatEuros(piece.prix_unitaire_eur)}</td>
      <td class="num">${piece.delai_semaines} sem.</td>
    </tr>`;
  }).join("");
  return `<h3>Les 7 pièces critiques</h3>
    <div class="table-wrap"><table>
      <thead><tr><th>Pièce</th><th class="num">Stock</th><th class="num">En commande</th><th class="num">Prix</th><th class="num">Délai</th></tr></thead>
      <tbody>${lignes}</tbody>
    </table></div>
    <p class="muted">P-REM-03 : stock initial 0, délai 3 semaines. P-REM-04 : stock 0 tant que REM-M3 reste sous surveillance, hors plafond pièces.</p>
    ${partie.tour === 1 ? `<div class="actions"><button type="button" class="secondaire" data-action="commander-alerte" data-ref="P-REM-03">Commander P-REM-03</button></div>` : ""}`;
}

function blocPc(): string {
  if (!partie) return "";
  const lignes = PIECES_CRITIQUES_N3.map((ref) => {
    const piece = pieceParRef(ref);
    const calcul = pointCommandePiece(piece);
    const pc = pcBrouillon[ref] ?? partie!.pcParRef[ref] ?? 0;
    const stock = quantiteStockN3(partie!.stock, ref);
    return `<div class="pc-ligne">
      <div>
        <strong>${esc(ref)}</strong>
        <p class="muted">GMAO : c = ${formatNombre(calcul.c, 4)} /sem. · D = ${calcul.d} · R = ${calcul.r} · q_inter = ${calcul.qInter} · stock ${stock}</p>
      </div>
      <label>PC
        <input type="range" min="0" max="8" step="1" value="${pc}" name="pc-${esc(ref)}" data-pc="${esc(ref)}" data-pc-kind="range" aria-label="Curseur PC ${esc(ref)}">
        <input type="number" min="0" max="20" step="1" value="${pc}" data-pc="${esc(ref)}" data-pc-kind="num" aria-label="PC ${esc(ref)}">
      </label>
    </div>`;
  }).join("");
  return `<h3>Points de commande</h3>
    <p>Règle chaque PC. Formule : R = ⌈D/2⌉, PC = max(⌈c × (D + R)⌉, q_inter, 1).</p>
    ${lignes}`;
}

function blocAlertesPc(): string {
  if (!partie || partie.tour < 2) return "";
  const alertes = PIECES_CRITIQUES_N3.filter((ref) => {
    const pc = pcBrouillon[ref] ?? partie!.pcParRef[ref];
    if (pc === undefined) return false;
    return alertePointCommande(quantiteStockN3(partie!.stock, ref), pc);
  });
  if (alertes.length === 0) return `<p class="ok">Aucune critique au point de commande.</p>`;
  return alertes
    .map((ref) => {
      const stock = quantiteStockN3(partie!.stock, ref);
      const pc = pcBrouillon[ref] ?? partie!.pcParRef[ref] ?? 0;
      return `<p class="alerte">${esc(ref)} : stock ${stock} ≤ PC ${pc}. Commande manuelle.
        <button type="button" class="secondaire" data-action="commander-alerte" data-ref="${esc(ref)}">Commander ${esc(ref)}</button></p>`;
    })
    .join("");
}

function blocRonde(): string {
  if (!partie) return "";
  if (!partie.budget.oVibAchete && partie.tour !== 1) {
    return `<p class="muted">Sans O-VIB, pas de ronde vibratoire.</p>`;
  }
  return `<fieldset><legend>Ronde vibratoire</legend>
    <label class="ligne"><input type="checkbox" name="ronde" ${rondeCoche ? "checked" : ""}>
      <span>Programmer la ronde (${formatHeures(RONDE_VIB_H)}, 1 mécanicien, machine en marche, 0 h d'arrêt). Une ronde oubliée laisse un trou sur la courbe.</span></label>
  </fieldset>`;
}

function blocInterventionRemM3(): string {
  if (!partie || partie.tour < 7 || partie.vibratoire.interventionFaite) return "";
  const malade = partie.maladeId !== null;
  const stock = quantiteStockN3(partie.stock, "P-REM-04");
  const radio = (id: typeof interventionRemM3Brouillon, texte: string) =>
    `<label class="ligne"><input type="radio" name="remm3" value="${id}" ${interventionRemM3Brouillon === id ? "checked" : ""}><span>${texte}</span></label>`;
  const options = malade
    ? [
        radio("samedi_dimanche", `Samedi + dimanche · ${formatEuros(coutInterventionProgrammeeRemM3(true, "samedi_dimanche").coutMoEur)} (80 €/h le dimanche)`),
        radio("sous_traitance", `Sous-traitance · ${formatEuros(coutInterventionProgrammeeRemM3(true, "sous_traitance").coutMoEur)}`),
        radio("attendre", "Attendre"),
      ]
    : [
        radio("samedi", `Samedi · ${INTERVENTION_REM_M3_H_HOMME} h·homme à 3 techniciens · ${formatEuros(COUT_MO_SAMEDI_REM_M3)} hors enveloppe`),
        radio("attendre", "Attendre"),
      ];
  return `<fieldset><legend>REM-M3 — intervention programmée</legend>
    <p>Outils O-PALAN + O-DYN, pièce P-REM-04 (stock ${stock}). 0 h d'arrêt production. Main-d'œuvre hors enveloppe de ${formatEuros(NIVEAU_3.budgetGlobalEur)}.</p>
    ${malade ? `<p class="alerte">Un technicien est malade : samedi + dimanche, ou sous-traitance.</p>` : ""}
    ${options.join("")}
  </fieldset>`;
}

function blocPreventifSamedi(): string {
  if (!partie || partie.tour < 4) return "";
  const radio = (id: string, texte: string) =>
    `<label class="ligne"><input type="radio" name="preventif" value="${esc(id)}" ${preventifBrouillon === id ? "checked" : ""}><span>${esc(texte)}</span></label>`;
  return `<fieldset><legend>Samedi — 0 ou 1 action préventive</legend>
    ${radio("aucune", "Aucune action ce samedi")}
    ${ACTIONS_PREVENTIVES.map((action) => radio(action.id, `${action.titre} — ${action.detail}`)).join("")}
    <p class="muted">Main-d'œuvre ${formatEuros(TAUX_SAMEDI_EUR_H)}/h, hors enveloppe.</p>
  </fieldset>`;
}

function ecranEvenements(): string {
  if (!partie) return "";
  const suite =
    partie.suite === "consignation" ? "Consigner avant d'intervenir" : partie.suite === "intervenir" ? "Décider de l'intervention" : "Passer au bilan";
  return `<section class="carte"><h2>Semaine ${partie.tour} — événements</h2>
    ${partie.panne ? htmlIllustrationPanne(partie.panne.modeId, partie.panne.eqId, partie.panne.diagnostic) : ""}
    <ul class="recit">${partie.recit
      .filter((ligne) => ligne.tour === partie!.tour)
      .map((ligne) => `<li>${esc(ligne.texte)}</li>`)
      .join("")}</ul>
    <div class="actions"><button type="button" data-action="lire">${suite}</button></div>
  </section>`;
}

export function htmlConsignationN3(p: PartieN3): string {
  const panne = p.panne;
  if (!panne) return "";
  const session = p.consignation.session;
  const mode = modeQuelconque(panne.modeId);
  const typeRequis = session?.typeRequis ?? (mode.consignation === "electrique" ? "electrique" : "les_deux");
  const typeOk = session?.typeChoisi === typeRequis;
  const etapes = etapesPourType(typeRequis);
  const faites = new Set(session?.etapesFaites ?? []);
  const prochaine = session ? prochaineEtape(session) : null;
  const cartes = melangerCartes(etapes, `${p.seedLabel}:${panne.modeId}:${panne.heure}`, Boolean(session?.guidee));
  const cartesHtml = cartes
    .map((etape) => {
      const faite = faites.has(etape.id);
      const attendue = Boolean(session?.guidee) && prochaine === etape.id;
      const titre = session?.guidee ? `${etape.rang}. ${esc(etape.titre)}` : esc(etape.titre);
      return `<button type="button" class="carte-consigne${faite ? " faite" : ""}${attendue ? " attendue" : ""}" data-action="consignation-etape" data-etape="${etape.id}" ${!typeOk || faite ? "disabled" : ""}>
        <strong>${titre}</strong>
        <span>${esc(etape.detail)}</span>
      </button>`;
    })
    .join("");
  const dernier = [...p.consignation.journal].reverse().find((ligne) => ligne.tour === p.tour && ligne.modeId === panne.modeId);
  const sessionOuverte = Boolean(session?.typeChoisi || (session?.etapesFaites.length ?? 0) > 0 || session?.mauvaisType || session?.oubli);
  const message =
    dernier && sessionOuverte
      ? `<p class="${dernier.malus > 0 ? "alerte rouge" : "ok"}">${esc(dernier.texte)}${dernier.malus ? ` (−${dernier.malus} pt)` : ""}</p>`
      : "";
  return `<section class="carte consignation">
    <h2>Consigner · ${esc(panne.eqId)}</h2>
    ${htmlIllustrationPanne(panne.modeId, panne.eqId, panne.diagnostic)}
    <p><strong>${esc(mode.designation)}</strong> · ${esc(libelleHoraire(panne.heure, heuresParSemaine()))}</p>
    <p>Type exigé : <strong>${typeRequis === "electrique" ? "électrique (NF C18-510)" : "les deux (NF C18-510 et ISO 14118)"}</strong>.</p>
    ${
      session?.guidee
        ? `<p class="alerte">Sofia, référente consignation, guide cette consignation. Pas de malus d'ordre pendant le guidage. Remets les 4 cartes dans l'ordre.</p>`
        : `<p class="muted">Guidage terminé. Une erreur d'ordre coûte −2 pts. L'intervention reste bloquée tant que l'ordre n'est pas juste.</p>`
    }
    <div class="choix-type">
      <button type="button" class="${session?.typeChoisi === "electrique" ? "" : "secondaire"}" data-action="consignation-type" data-type="electrique">Électrique</button>
      <button type="button" class="${session?.typeChoisi === "les_deux" ? "" : "secondaire"}" data-action="consignation-type" data-type="les_deux">Les deux</button>
    </div>
    ${message}
    <div class="cartes-consigne">${cartesHtml}</div>
    <p class="muted">Malus sécurité : −5 oubli ou mauvais type, −2 erreur d'ordre, plafond −15. Cumul actuel : ${malusSecurite(p.consignation)} / 15.</p>
    <div class="actions">
      <button type="button" class="danger" data-action="tenter-intervenir">Intervenir sans consigner</button>
    </div>
    <p class="muted">« Intervenir » reste bloqué tant que le bon type n'est pas validé dans l'ordre exact.</p>
  </section>`;
}

function ecranConsignation(): string {
  if (!partie) return "";
  return htmlConsignationN3(partie);
}

function ecranArbitrage(): string {
  if (!partie) return "";
  const motif = partie.dernierVerdict?.motif ?? "Rupture à arbitrer.";
  const excusee = partie.dernierVerdict?.excusee === true;
  return `<section class="carte">
    <h2>Arbitrage express</h2>
    <p class="${excusee ? "alerte" : "alerte rouge"}">${esc(motif)}</p>
    <p>${excusee ? "Rupture excusée (E03 ou E04) : la partie continue. Choisis l'express +50 % ou l'attente de la livraison." : "Garde-fou d'équité : express ou attente, sans arrêt immédiat."}</p>
    <div class="actions">
      <button type="button" data-action="arbitrage-express">Commander en express (+50 %)</button>
      <button type="button" class="secondaire" data-action="arbitrage-attendre">Attendre la livraison</button>
    </div>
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
  const corps =
    diagnostic.etape === "famille"
      ? `<fieldset><legend>Famille</legend>
          <label class="ligne"><input type="radio" name="famille" value="mecanique" required><span>Mécanique</span></label>
          <label class="ligne"><input type="radio" name="famille" value="electrique" required><span>Électricité</span></label>
        </fieldset>`
      : `<fieldset><legend>Mode de défaillance</legend>
          <p class="muted">Famille retenue : ${esc(libelleFamille(fiche.famille))}.</p>
          ${choixDiagnostic(panne.modeId, cleMelangeDiagnostic(partie.seedLabel, panne.modeId, panne.heure))
            .map((item, index) => `<label class="ligne"><input type="radio" name="mode" value="${index}" required><span>${esc(item.texte)}</span></label>`)
            .join("")}
        </fieldset>`;
  return `<section class="carte"><h2>Diagnostic · ${esc(nom(panne.eqId))}</h2>
    ${htmlIllustrationPanne(panne.modeId, panne.eqId, diagnostic)}
    <p>${esc(libelleHoraire(panne.heure, heuresParSemaine()))}. Pars des symptômes.</p>
    <p><strong>${esc(fiche.symptomes)}</strong></p>
    <form data-form="n3-diagnostic">${corps}${message}
      <p class="muted">Une erreur ajoute ${formatHeures(PENALITE_DIAGNOSTIC_H)} de détection.</p>
      <div class="actions"><button type="submit">Vérifier le diagnostic</button></div>
    </form>
  </section>`;
}

function ecranIntervenir(): string {
  if (!partie?.panne) return "";
  if (!interventionAutorisee(partie.consignation)) return ecranConsignation();
  if (partie.panne.diagnostic && partie.panne.diagnostic.etape !== "resolu") return ecranDiagnostic();
  preparerBrouillon();
  const panne = partie.panne;
  const mode = modeQuelconque(panne.modeId);
  const epi = catalogueEpi()
    .map((item) => {
      const coche = brouillon.epi.includes(item) ? "checked" : "";
      return `<label class="ligne"><input type="checkbox" name="epi" value="${esc(item)}" ${coche}> ${esc(item)}</label>`;
    })
    .join("");
  const techs = TECHNICIENS_N3.map((tech) => {
    const malade = tech.id === partie?.maladeId;
    const coche = brouillon.techniciens.includes(tech.id) ? "checked" : "";
    return `<label class="ligne"><input type="checkbox" name="tech" value="${tech.id}" ${coche} ${malade ? "disabled" : ""}>
      <span>${esc(tech.prenom)}${malade ? " · malade" : ""}</span></label>`;
  }).join("");
  const pieces = panne.pieces.length
    ? panne.pieces.map((piece) => `${piece.ref} × ${piece.quantite} (stock ${quantiteStockN3(partie!.stock, piece.ref)})`).join(", ")
    : "aucune pièce";
  const stockInsuffisant = panne.pieces.some((piece) => quantiteStockN3(partie!.stock, piece.ref) < piece.quantite);
  return `<section class="grille deux"><div class="carte">
      <h2>Intervenir · ${esc(panne.eqId)}</h2>
      ${htmlIllustrationPanne(panne.modeId, panne.eqId, panne.diagnostic)}
      <p class="ok">Consignation validée.</p>
      <p><strong>${esc(mode.designation)}</strong> · ${esc(mode.id_mode)}<br>${esc(libelleHoraire(panne.heure, heuresParSemaine()))}</p>
      <p>Détection ${formatHeures(panne.detection + supplementDiagnostic(panne.diagnostic))} · réparation estimée ${formatHeures(panne.reparation)} · remise ${formatHeures(panne.remise)}.</p>
      <p>Pièces : ${esc(pieces)}.</p>
      ${stockInsuffisant ? `<p class="alerte rouge">Stock critique insuffisant si tu prends au magasin : rupture possible, éventuellement arrêt immédiat.</p>` : ""}
      <form data-form="n3-intervention">
        <fieldset><legend>EPI du mode</legend>${epi}
          ${brouillon.epi.length > 0 && !epiComplet(mode, brouillon.epi) ? `<p class="alerte">EPI attendus : ${esc(epiAttendu(mode).join(", ") || "aucun")}.</p>` : ""}
        </fieldset>
        <fieldset><legend>Action</legend>
          ${radio("nature", "curatif", "Réparation curative")}
          ${depannageAutorise(mode) ? radio("nature", "palliatif", `Dépannage provisoire (${formatHeures(regleDepannage(mode).duree_reparation_active_h)})`) : ""}
        </fieldset>
        <fieldset><legend>Qui intervient ?</legend>
          ${radio("intervenant", "interne", "Interne")}
          ${radio("intervenant", "sous_traitance", `Sous-traitance · ${formatEuros(usine.couts.sous_traitance_eur_par_h)}/h`)}
          ${techs}
        </fieldset>
        ${panne.pieces.length && brouillon.nature === "curatif" ? blocAppro(panne.pieces[0]?.ref ?? "") : ""}
        ${besoinDepassement() ? `<label>Montant standard de la demande (€)<input name="montant" inputmode="decimal" value="${esc(brouillon.montant)}"></label>` : ""}
        <div class="actions"><button type="submit">Confirmer l'intervention</button></div>
      </form>
    </div>
    <aside class="carte"><h3>Ligne</h3>
      <p>${panne.eqId === "REM" ? "Goulot : tout l'arrêt est répercuté." : "Hors remplisseuse : 10 min absorbées, le surplus est répercuté à 1 200 €/h."}</p>
    </aside>
  </section>`;
}

function ecranBilan(): string {
  if (!partie?.bilan) return "";
  const bilan = partie.bilan;
  const photo = bilan.photo;
  const fini = bilanFini(bilan);
  const preuve = bilan.preuve
    ? bilan.preuve.resolu
      ? `<div class="champ"><strong>${esc(bilan.preuve.libelle)}</strong>
          <p class="${bilan.preuve.correctionAffichee ? "alerte" : "ok"}">${
            bilan.preuve.correctionAffichee ? `Correction : ${bilan.preuve.attendu}.` : "Preuve juste."
          }</p></div>`
      : `<div class="champ"><label>${esc(bilan.preuve.libelle)} (${bilan.preuve.points} pts)
          <input name="preuve" inputmode="decimal" autocomplete="off"></label>
          ${bilan.preuve.essais > 0 ? `<p class="alerte">Pas encore. Un second essai est possible.</p>` : ""}</div>`
    : "";
  const questions = bilan.questions.map((question) => questionHtml(question, fini)).join("");
  const atelier = bilan.atelier ? atelierHtml(bilan.atelier.resolu, fini) : "";
  const aoLignes = ORDRE_LIGNE.map((id) => {
    const ind = photo.parMachine[id];
    return `<tr><td>${esc(nom(id))}</td><td class="num">${formatPourcent(ind?.Ao ?? 0)}</td><td class="num">${formatNombre(ind?.sommeTA ?? 0, 2)}</td></tr>`;
  }).join("");
  const corps = `${preuve}${questions ? `<div class="qcm-lecture"><h3>Questions de lecture</h3>${questions}</div>` : ""}${atelier}`;
  return `<section class="carte"><h2>Bilan de la semaine ${bilan.tour}</h2>
    ${htmlFeedbackAccumulation(photo)}
    <div class="table-wrap"><table>
      <thead><tr><th>Machine</th><th class="num">Ao propre</th><th class="num">ΣTA (h)</th></tr></thead>
      <tbody>${aoLignes}</tbody>
    </table></div>
    <p>A_ligne ${formatPourcent(photo.aLigne)} · TRS ${formatPourcent(photo.trs)} · absorbé ${formatHeures(photo.sommeTaAbsorbe)} · répercuté hors REM ${formatHeures(photo.sommeTaRepercuteHorsRem)}.</p>
    ${
      fini
        ? `${corps}<div class="actions"><button type="button" data-action="tour-suivant">${partie.tour >= NIVEAU_3.nbTours ? "Voir la note" : "Semaine suivante"}</button></div>`
        : `<form data-form="n3-saisie">${corps}<div class="actions"><button type="submit">Vérifier</button></div></form>`
    }
  </section>`;
}

function questionHtml(question: QuestionLectureN3, fini: boolean): string {
  if (fini || question.resolu) {
    const texte = question.correctionAffichee
      ? `Correction : ${question.choix.find((item) => item.id === question.reponse)?.texte ?? question.reponse}`
      : "Juste.";
    return `<div class="qcm-item"><p><strong>${esc(question.enonce)}</strong></p><p class="${question.correctionAffichee ? "alerte" : "ok"}">${esc(texte)}</p></div>`;
  }
  const choix = question.choix
    .map((item) => `<label class="ligne"><input type="radio" name="q-${esc(question.id)}" value="${esc(item.id)}" required><span>${esc(item.texte)}</span></label>`)
    .join("");
  const indice = question.essais > 0 ? `<p class="alerte">Pas encore. Un second essai est possible.</p>` : "";
  return `<fieldset class="qcm-item"><legend>${esc(question.enonce)}</legend>${choix}${indice}</fieldset>`;
}

function atelierHtml(resolu: boolean, fini: boolean): string {
  const exercice = exerciceAtelierN3();
  if (resolu || fini) {
    return `<div class="champ"><strong>Atelier final</strong><p>${esc(exercice.enonce)}</p></div>`;
  }
  const champs = exercice.saisies
    .map((saisie) => `<div class="champ"><label>${esc(saisie.libelle)}<input name="atelier-${esc(saisie.id)}" inputmode="decimal"></label></div>`)
    .join("");
  return `<h3>Exercice d'atelier</h3><p>${esc(exercice.enonce)}</p>${champs}`;
}

function pageFin(): string {
  if (!partie) return "";
  const evaluation = evaluerNiveau3(partie);
  const score = evaluation.score;
  const etoiles = "★★★".slice(0, score.etoiles) + "☆☆☆".slice(0, 3 - score.etoiles);
  const motif = partie.ruptureNonExcusee
    ? partie.dernierVerdict?.motif ?? "Rupture critique non excusée."
    : partie.rupturesExcusees > 0
      ? `${partie.rupturesExcusees} rupture${partie.rupturesExcusees > 1 ? "s" : ""} excusée${partie.rupturesExcusees > 1 ? "s" : ""} (E03/E04).`
      : "Aucune rupture critique non excusée.";
  const titre = partie.ruptureNonExcusee ? "Partie arrêtée" : "Fin de partie";
  return `${bandeau()}<main class="page">
    ${htmlBandeauCritiquesN3(partie)}
    <section class="carte">
      <p class="kicker">${titre} · niveau 3 · graine ${esc(partie.seedLabel)}</p>
      <p class="palier ${score.passage ? "oui" : "non"}">${score.passage ? "réussi" : "à refaire"}</p>
      <p class="etoiles">${etoiles}</p>
      <p class="note">${formatNombre(score.note20, 1)} <span style="font-size:1rem">/ 20</span></p>
      <p>${esc(motif)}</p>
      <p>Score ${formatNombre(score.total, 1)} / 100 après malus sécurité. Avant malus : ${formatNombre(score.totalAvantMalus, 1)}.</p>
      <div class="chiffres">
        <div class="chiffre"><b>${formatNombre(score.pointsAo, 1)}</b><span>Ao goulot / 30 · objectif 93 %</span></div>
        <div class="chiffre"><b>${formatNombre(score.pointsCout, 1)}</b><span>coût global / 25</span></div>
        <div class="chiffre"><b>${formatNombre(score.pointsTrs, 1)}</b><span>TRS / 20 · objectif 65 %</span></div>
        <div class="chiffre"><b>${formatNombre(score.pointsJustesse, 1)}</b><span>justesse / 25</span></div>
      </div>
      <p>Justesse : preuves ${formatNombre(score.pointsPreuves, 1)} / 8 · lectures ${formatNombre(score.pointsLectures, 1)} / 8 · PC ${formatNombre(score.pointsPc, 1)} / 6 · atelier ${formatNombre(score.pointsAtelier, 1)} / 3.</p>
      <p>Malus sécurité : −${formatNombre(score.malusSecurite, 0)} (plafond 15), retiré avant étoiles et note /20.</p>
      <p>Condition de passage : aucune rupture critique non excusée. ${partie.badgePilote ? "Badge Pilote obtenu." : "Badge Pilote non obtenu."}</p>
      ${statutScore ? `<p class="muted">${esc(statutScore)}</p>` : ""}
      <div class="chiffres">
        <div class="chiffre"><b>${formatPourcent(evaluation.photo.parMachine.REM?.Ao ?? 0)}</b><span>Ao remplisseuse</span></div>
        <div class="chiffre"><b>${formatPourcent(evaluation.photo.aLigne)}</b><span>A_ligne</span></div>
        <div class="chiffre"><b>${formatPourcent(evaluation.photo.trs)}</b><span>TRS</span></div>
        <div class="chiffre"><b>${formatEuros(evaluation.coutGlobal)}</b><span>coût global noté</span></div>
        <div class="chiffre"><b>${formatEuros(evaluation.coutReference)}</b><span>coût de référence</span></div>
        <div class="chiffre"><b>${formatEuros(partie.budget.investissementOutilEur)}</b><span>O-VIB dans le coût global</span></div>
      </div>
      ${carte ? htmlCarteN3(partie.pseudo, partie.consignation, partie.formationsFaites, partie.badgePilote) : ""}
      <div class="actions">
        <button type="button" data-action="export-n3">Exporter le CSV</button>
        <button type="button" class="secondaire" data-action="rejouer-n3">Rejouer cette graine</button>
        <button type="button" class="secondaire" data-action="accueil">Autre partie</button>
      </div>
    </section>
  </main>`;
}

function magasinHtml(): string {
  const etat: EtatStockInventaire = partie
    ? {
        stocks: new Map(usine.pieces.map((piece) => [piece.ref, quantiteStockN3(partie!.stock, piece.ref)])),
        commandes: new Map(usine.pieces.map((piece) => [piece.ref, quantiteEnCommandeN3(partie!, piece.ref)])),
      }
    : { stocks: new Map(), commandes: new Map() };
  const outils = (usine.outillages ?? [])
    .map((outil) => {
      if (outil.id_outil === "O-VIB") {
        const mention = partie?.budget.oVibAchete ? "acheté" : "achat obligatoire semaine 1";
        return `<li><strong>${esc(outil.designation)}</strong> (${esc(outil.id_outil)}) — ${mention}</li>`;
      }
      return `<li><strong>${esc(outil.designation)}</strong> (${esc(outil.id_outil)}) — disponible</li>`;
    })
    .join("");
  const possession = partie ? coutPossessionSemaineN3(partie.stock) : 0;
  return `<div class="inventaire-fond"><div class="inventaire-panneau" role="dialog">
    <div class="inventaire-entete"><h2>Magasin</h2><button type="button" data-action="fermer-inventaire">Fermer</button></div>
    ${partie ? htmlBandeauCritiquesN3(partie) : ""}
    <p>Possession cette semaine : ${formatEuros(possession)} (0,4 % de la valeur du stock).</p>
    <h3>Pièces</h3>
    <div class="table-wrap">${htmlPieces(lignesPieces(usine, etat, 3), partie !== null)}</div>
    <h3>Outillage</h3><ul>${outils}</ul>
  </div></div>`;
}

function htmlReservoir(amont: string, photo: PhotoLigneN3): string {
  if (amont === "REM") {
    return `<div class="reservoir goulot" title="Pas d'accumulation sur le goulot"><span>goulot</span></div>`;
  }
  const details = photo.details.filter((item) => item.idEquipement === amont);
  const ta = details.reduce((s, item) => s + item.taH, 0);
  const absorbe = details.reduce((s, item) => s + item.absorbeH, 0);
  const fill = Math.min(100, (Math.min(ta, ABSORPTION_H) / ABSORPTION_H) * 100);
  const deborde = ta > ABSORPTION_H + 1e-9;
  return `<div class="reservoir${deborde ? " deborde" : ""}" title="Accumulation 10 min après ${amont}">
    <i style="height:${fill}%"></i>
    <span>10 min<br>${formatNombre(absorbe * 60, 0)} abs.</span>
  </div>`;
}

function bilanFini(bilan: NonNullable<PartieN3["bilan"]>): boolean {
  if (bilan.preuve && !bilan.preuve.resolu) return false;
  if (bilan.questions.some((question) => !question.resolu)) return false;
  if (bilan.atelier && !bilan.atelier.resolu) return false;
  return true;
}

function ajouterLigne(form: HTMLFormElement): void {
  const data = new FormData(form);
  memoriserPlanning(data);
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
  saisieRef = "";
  saisieQte = "1";
}

function memoriserPlanning(data: FormData): void {
  if (data.has("ref")) saisieRef = String(data.get("ref") ?? "").trim().toUpperCase();
  if (data.has("qte")) saisieQte = String(data.get("qte") ?? "1");
  if (data.has("delai")) saisieDelai = data.get("delai") === "express" ? "express" : "standard";
  if (partie?.tour === 1) oVibCoche = data.get("ovib") === "on";
  rondeCoche = data.get("ronde") === "on";
  const preventif = String(data.get("preventif") ?? "");
  if (preventif) preventifBrouillon = preventif;
  const rem = String(data.get("remm3") ?? "");
  if (rem === "samedi" || rem === "samedi_dimanche" || rem === "sous_traitance" || rem === "attendre") {
    interventionRemM3Brouillon = rem;
  }
  for (const ref of PIECES_CRITIQUES_N3) {
    const brut = data.get(`pc-${ref}`);
    if (brut !== null) {
      const n = Number(brut);
      if (Number.isInteger(n) && n >= 0) pcBrouillon[ref] = n;
    }
  }
  memoriserMontants(data);
}

function demandesDepuis(data: FormData): DemandeDepassement[] {
  memoriserMontants(data);
  if (!partie) return [];
  const apercu = preparerBon(partie.budget.cumulPiecesEur, brouillonLignes, []);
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

function preparerPc(): void {
  if (!partie) return;
  for (const ref of PIECES_CRITIQUES_N3) {
    if (pcBrouillon[ref] === undefined) pcBrouillon[ref] = partie.pcParRef[ref] ?? 0;
  }
}

function preparerBrouillon(): void {
  if (!partie?.panne) return;
  const cle = `${partie.tour}-${partie.panne.modeId}-${partie.panne.heure}`;
  if (cle === panneCle) return;
  panneCle = cle;
  brouillon = brouillonVierge();
}

function lireBrouillon(data: FormData): void {
  const nature = data.get("nature");
  const intervenant = data.get("intervenant");
  const appro = data.get("approvisionnement");
  brouillon = {
    nature: nature === "palliatif" ? "palliatif" : "curatif",
    intervenant: intervenant === "sous_traitance" ? "sous_traitance" : "interne",
    approvisionnement: appro === "stock" || appro === "express" || appro === "standard" ? appro : "",
    techniciens: data.getAll("tech").map(String),
    epi: data.getAll("epi").map(String),
    montant: String(data.get("montant") ?? brouillon.montant),
  };
}

function choixDepuis(): ChoixN3 | null {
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
      : demandesPourPlafond(partie.budget.cumulPiecesEur, lignes);
  return {
    nature: brouillon.nature,
    intervenant: brouillon.intervenant,
    approvisionnement: brouillon.approvisionnement || "stock",
    techniciens: brouillon.techniciens,
    epi: brouillon.epi,
    demandes,
  };
}

function besoinDepassement(): boolean {
  if (!partie?.panne || (brouillon.approvisionnement !== "express" && brouillon.approvisionnement !== "standard")) return false;
  const lignes = partie.panne.pieces.map((piece) => ({
    ref: piece.ref,
    qte: piece.quantite,
    delai: brouillon.approvisionnement as "express" | "standard",
  }));
  return preparerBon(partie.budget.cumulPiecesEur, lignes, []).lignes.some((ligne) => ligne.depasse);
}

function blocAppro(ref: string): string {
  const piece = usine.pieces.find((item) => item.ref === ref);
  const express = piece ? formatHeures((piece.delai_express_semaines ?? 0) * heuresParSemaine()) : "";
  const standard = piece ? `${piece.delai_semaines} sem.` : "";
  return `<fieldset><legend>Pièce</legend>
    ${radio("approvisionnement", "stock", "Magasin · attente 0,25 h")}
    ${radio("approvisionnement", "express", `Express · ${express}, +50 %`)}
    ${radio("approvisionnement", "standard", `Standard · ${standard}, retard possible`)}
  </fieldset>`;
}

function radio(nom: string, valeur: string, titre: string): string {
  const courant = (brouillon as unknown as Record<string, string>)[nom];
  return `<label class="ligne"><input type="radio" name="${nom}" value="${valeur}" ${courant === valeur ? "checked" : ""}><span>${titre}</span></label>`;
}

function brouillonVierge(): BrouillonAction {
  return { nature: "curatif", intervenant: "interne", approvisionnement: "", techniciens: [], epi: [], montant: "" };
}

function reinitialiserBrouillons(): void {
  brouillonLignes = [];
  preventifBrouillon = "aucune";
  montantsDemande = {};
  pcBrouillon = {};
  oVibCoche = true;
  rondeCoche = true;
  interventionRemM3Brouillon = "attendre";
  brouillon = brouillonVierge();
  panneCle = "";
}

function melangerCartes<T extends { id: string }>(items: readonly T[], cle: string, guidee: boolean): T[] {
  if (guidee) return [...items];
  const copie = [...items];
  let state = graineDepuisTexte(cle);
  for (let i = copie.length - 1; i > 0; i--) {
    const tirage = suivant(state);
    state = tirage.state;
    const j = Math.floor(tirage.value * (i + 1));
    const courant = copie[i];
    copie[i] = copie[j] as T;
    copie[j] = courant as T;
  }
  return copie;
}

function telecharger(): void {
  if (!partie) return;
  const evaluation = evaluerNiveau3(partie);
  const lignes = [
    "type;tour;equipement;mode;arret_h;direct;indirect;total",
    ["synthese", "", "", "score", evaluation.score.total, "", "", ""].join(";"),
    ["synthese", "", "", "note_sur_20", evaluation.score.note20, "", "", ""].join(";"),
    ["synthese", "", "", "cout_global", evaluation.coutGlobal, "", "", ""].join(";"),
    ["synthese", "", "", "malus_securite", evaluation.score.malusSecurite, "", "", ""].join(";"),
  ];
  for (const ev of partie.evenements) {
    lignes.push(
      [ev.type_maintenance, ev.tour, ev.id_equipement, ev.id_mode_defaillance, ev.duree_arret_totale_h, ev.cout_direct_eur, ev.cout_indirect_eur, ev.cout_total_eur].join(";"),
    );
  }
  const blob = new Blob([lignes.join("\n")], { type: "text/csv;charset=utf-8" });
  const lien = document.createElement("a");
  lien.href = URL.createObjectURL(blob);
  lien.download = `niveau3-${partie.pseudo || "partie"}-${partie.seedLabel}.csv`;
  lien.click();
  URL.revokeObjectURL(lien.href);
}

function envoyerScore(): void {
  if (!partie || partie.phase !== "termine") return;
  const stockage = stockageNavigateur();
  const id = localStorage.getItem(CLE_ID) || crypto.randomUUID();
  const ligne = resultatDepuisPartieN3(partie, id);
  if (!ligne) {
    statutScore = "Score non envoyé : la ligne a été refusée.";
    return;
  }
  if (dejaEnvoye(stockage, id)) {
    statutScore = messageApresEnvoi("envoye", URL_ENVOI_SCORES);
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

function sauver(): void {
  if (!partie) return;
  try {
    localStorage.setItem(CLE, JSON.stringify(partie));
  } catch {
    /* navigation privée */
  }
}

function lireSauvegarde(): PartieN3 | null {
  try {
    const brut = localStorage.getItem(CLE);
    if (!brut) return null;
    const lu = JSON.parse(brut) as PartieN3;
    if (lu.niveau !== 3 || lu.version !== 1 || !lu.seedLabel || !lu.phase) return null;
    return restaurerPartieN3(lu);
  } catch {
    return null;
  }
}

function formationAAfficher(): boolean {
  if (!partie) return false;
  if (formationsReporteesTour !== partie.tour) {
    formationsReportees = new Set();
    formationsReporteesTour = partie.tour;
  }
  return preparerFormationN3(partie.tour, partie.phase, [...partie.formationsFaites, ...formationsReportees]);
}

function nom(id: string): string {
  const designation = usine.equipements.find((eq) => eq.id_equipement === id)?.designation ?? id;
  return designation.split(/[\s(]/)[0] || id;
}

function esc(valeur: string): string {
  return valeur.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] ?? c);
}
