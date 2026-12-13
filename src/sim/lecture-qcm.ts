import { formatEuros, formatHeures, formatNombre, formatPourcent } from "./format";
import { badgeDePreuve, type ClePreuve, type IdFormation } from "./formations-n2";
import { ORDRE_LIGNE, type PhotoLigne } from "./ligne-n2";
import { NIVEAU_2 } from "./niveau2-regles";
import { usine } from "./usine";

/**
 * Preuve unique puis QCM de lecture, dans les 18 points de calculs.
 *
 * Formule, poids 18 / 5 / 2 inchangés :
 *   justesse = (Σ crédit des preuves + Σ crédit des QCM + Σ crédit 0 des champs encore automatiques au tour 8)
 *              / (nombre de ces questions)
 *   crédit = 1 si juste au premier essai, 0,5 au second, 0 si la correction est affichée
 *   un champ GMAO auto n'est pas une question : sa preuve a déjà été notée
 *   un champ rempli par le jeu sans badge n'est pas une question, sauf au tour 8 où il vaut 0
 *   pointsCalculs = 18 × justesse
 *   pointsBon = 5 × ratio des bons de commande
 *   pointsDepassement = 2 × ratio des dépassements
 *   pointsJustesse = pointsCalculs + pointsBon + pointsDepassement
 *
 * La preuve d'une famille est le premier bilan où le badge est acquis et l'indicateur est calculable.
 * Pour l'Ai (MTBF, MTTR, MDT : N = 0 rend l'indicateur indéfini), elle est reportée tant qu'aucune
 * machine n'a N ≥ 1. La semaine 8 vaut preuve si le badge est acquis, ou si la preuve attendait encore.
 * MTBF et MTTR/MDT (F2, F3) restent des exercices de formation : ils n'ouvrent pas de champ au bilan.
 */
export const FORMULE_POINTS_CALCULS =
  "pointsCalculs = 18 × (Σ preuves + Σ QCM + Σ automatiques du tour 8) / N ; crédit 1 / 0,5 / 0 ; GMAO auto hors moyenne ; bons ×5 ; dépassements ×2";

export const SEUIL_LECTURE_PT = 0.5;

const ECART_HEURE = 1e-4;
const ECART_EURO = 0.01;
const ECART_POINT_MACHINE = 0.05;

export interface ChoixLecture {
  id: string;
  texte: string;
}

export interface QcmLecture {
  id: string;
  famille: ClePreuve;
  enonce: string;
  choix: ChoixLecture[];
  reponse: string;
  essais: number;
  resolu: boolean;
  correctionAffichee: boolean;
  reponseSaisie: string | null;
  dernierMessage: string | null;
}

/** Événement réduit, assez pour lire ΣTA, l'écart Ai − Ao et le coût d'une panne. */
export interface EvenementLecture {
  tour: number;
  id_equipement: string;
  id_mode_defaillance: string;
  description: string;
  type_maintenance: string;
  hors_temps_ouverture: boolean;
  duree_detection_h: number;
  duree_attente_logistique_h: number;
  duree_remise_en_service_h: number;
  cout_pieces_eur: number;
  cout_main_oeuvre_eur: number;
  cout_sous_traitance_eur: number;
  cout_arret_production_eur: number;
  cout_total_eur: number;
}

export interface ContexteLecture {
  photo: PhotoLigne;
  evenements: readonly EvenementLecture[];
  preuvesFaites: readonly string[];
  badges: readonly IdFormation[];
  tour: number;
}

export function creditQcm(qcm: Pick<QcmLecture, "resolu" | "correctionAffichee" | "essais">): number {
  if (!qcm.resolu || qcm.correctionAffichee) return 0;
  return qcm.essais === 0 ? 1 : 0.5;
}

export function correctionQcm(qcm: Pick<QcmLecture, "choix" | "reponse">): string {
  const choix = qcm.choix.find((item) => item.id === qcm.reponse);
  return choix ? `Réponse : ${choix.texte}` : "La correction est affichée.";
}

/** L'Ai n'est calculable que si au moins une machine a N ≥ 1 panne. */
export function aiCalculable(photo: PhotoLigne): boolean {
  return ORDRE_LIGNE.some((id) => {
    const ind = photo.parMachine[id];
    return ind !== undefined && ind.N >= 1 && ind.Ai !== null;
  });
}

/**
 * À la clôture du bilan : la famille dont les champs venaient d'être saisis devient prouvée.
 * L'Ai sans aucune panne reste en attente, sauf à la semaine 8.
 */
export function preuvesApresCloture(
  faites: readonly ClePreuve[],
  badges: readonly IdFormation[],
  photo: PhotoLigne,
  tour: number,
): ClePreuve[] {
  const suite: ClePreuve[] = [...faites];
  const familles: ClePreuve[] = ["ai", "ao", "aligne", "trs", "cout"];
  for (const cle of familles) {
    if (suite.includes(cle)) continue;
    if (!badges.includes(badgeDePreuve(cle))) continue;
    if (cle === "ai" && !aiCalculable(photo) && tour < NIVEAU_2.nbTours) continue;
    suite.push(cle);
  }
  return suite;
}

/**
 * 2 à 4 QCM au plus, dans l'ordre Ao, écart Ai − Ao, TRS, coût, puis A_ligne si la place reste.
 * Chaque question exige la preuve déjà faite (indicateur en GMAO auto) et une réponse unique.
 */
export function genererQcmLecture(ctx: ContexteLecture): QcmLecture[] {
  const questions = [qcmAo(ctx), qcmEcart(ctx), qcmTrs(ctx), qcmCout(ctx)].filter((qcm): qcm is QcmLecture => qcm !== null);
  if (questions.length < 4) {
    const aligne = qcmAligne(ctx);
    if (aligne) questions.push(aligne);
  }
  return questions.slice(0, 4);
}

function preuveFaite(cle: ClePreuve, ctx: ContexteLecture): boolean {
  return ctx.preuvesFaites.includes(cle) && ctx.badges.includes(badgeDePreuve(cle));
}

function nouveauQcm(partiel: Pick<QcmLecture, "id" | "famille" | "enonce" | "choix" | "reponse">): QcmLecture {
  return {
    ...partiel,
    essais: 0,
    resolu: false,
    correctionAffichee: false,
    reponseSaisie: null,
    dernierMessage: null,
  };
}

function qcmAo(ctx: ContexteLecture): QcmLecture | null {
  if (!preuveFaite("ao", ctx)) return null;
  const machines = ORDRE_LIGNE.flatMap((id) => {
    const ind = ctx.photo.parMachine[id];
    return ind ? [{ id, sommeTA: ind.sommeTA }] : [];
  });
  if (machines.length === 0) return null;
  const max = Math.max(...machines.map((machine) => machine.sommeTA));
  if (max <= ECART_HEURE) return null;
  const gagnants = machines.filter((machine) => Math.abs(machine.sommeTA - max) <= ECART_HEURE);
  if (gagnants.length !== 1) return null;
  const gagnant = gagnants[0];
  if (!gagnant) return null;
  return nouveauQcm({
    id: "ao",
    famille: "ao",
    enonce: "Quelle machine a le plus grand ΣTA ?",
    choix: machines.map((machine) => ({
      id: machine.id,
      texte: `${nomMachine(machine.id)} — ${formatHeures(machine.sommeTA)}`,
    })),
    reponse: gagnant.id,
  });
}

function qcmEcart(ctx: ContexteLecture): QcmLecture | null {
  if (!preuveFaite("ai", ctx)) return null;
  const candidats = ORDRE_LIGNE.flatMap((id) => {
    const ind = ctx.photo.parMachine[id];
    if (!ind || ind.Ai === null) return [];
    const ecart = ind.Ai - ind.Ao;
    if (ecart < SEUIL_LECTURE_PT - 1e-9) return [];
    return [{ id, ecart }];
  });
  if (candidats.length === 0) return null;
  const meilleur = Math.max(...candidats.map((candidat) => candidat.ecart));
  const tete = candidats.filter((candidat) => Math.abs(candidat.ecart - meilleur) <= ECART_POINT_MACHINE);
  const unique = tete.length === 1 ? tete[0] : undefined;
  const heures = unique ? heuresHorsReparation(ctx.evenements, unique.id) : { detection: 0, attente: 0, remise: 0 };
  const enonce = unique
    ? `L'écart Ai − Ao de ${nomMachine(unique.id)} est de ${formatNombre(unique.ecart, 2)} points. Il vient surtout de :`
    : "L'écart Ai − Ao atteint au moins 0,5 point. Il vient surtout de :";
  return nouveauQcm({
    id: "ecart-ai-ao",
    famille: "ai",
    enonce,
    choix: [
      { id: "hors-reparation", texte: texteHorsReparation(heures) },
      { id: "reparation", texte: "La réparation active seule" },
      { id: "rebuts", texte: "Les rebuts de production" },
      { id: "coupure", texte: "La coupure électrique" },
    ],
    reponse: "hors-reparation",
  });
}

function qcmTrs(ctx: ContexteLecture): QcmLecture | null {
  if (!preuveFaite("trs", ctx)) return null;
  const taux = [
    { id: "do", libelle: "Do", valeur: ctx.photo.do },
    { id: "tp", libelle: "Tp", valeur: ctx.photo.tp },
    { id: "tq", libelle: "Tq", valeur: ctx.photo.tq },
  ];
  const tries = [...taux].sort((a, b) => a.valeur - b.valeur);
  const bas = tries[0];
  const suivant = tries[1];
  if (!bas || !suivant || suivant.valeur - bas.valeur < SEUIL_LECTURE_PT - 1e-9) return null;
  return nouveauQcm({
    id: "trs",
    famille: "trs",
    enonce: "Quel taux est strictement le plus bas parmi Do, Tp et Tq ?",
    choix: taux.map((item) => ({ id: item.id, texte: `${item.libelle} (${formatPourcent(item.valeur)})` })),
    reponse: bas.id,
  });
}

function qcmCout(ctx: ContexteLecture): QcmLecture | null {
  if (!preuveFaite("cout", ctx)) return null;
  const pannes = ctx.evenements
    .map((ev, index) => ({ ev, index }))
    .filter(({ ev }) => ev.tour === ctx.tour && ev.type_maintenance.startsWith("corrective"));
  if (pannes.length === 0) return null;
  const comptes = new Map<string, number>();
  for (const { ev } of pannes) comptes.set(ev.id_mode_defaillance, (comptes.get(ev.id_mode_defaillance) ?? 0) + 1);
  const vus = new Map<string, number>();
  const lignes = pannes.map(({ ev, index }) => {
    const rang = (vus.get(ev.id_mode_defaillance) ?? 0) + 1;
    vus.set(ev.id_mode_defaillance, rang);
    const doublon = (comptes.get(ev.id_mode_defaillance) ?? 0) > 1;
    const postes = postesCout(ev);
    const tries = [...postes].sort((a, b) => b.montant - a.montant);
    const premier = tries[0];
    const second = tries[1];
    const dominant = premier && second && premier.montant - second.montant >= ECART_EURO ? premier : null;
    return {
      cle: `${ev.id_mode_defaillance}-${index}`,
      libelle: doublon ? `${ev.id_mode_defaillance} · ${ev.description} (${rang})` : `${ev.id_mode_defaillance} · ${ev.description}`,
      total: ev.cout_total_eur,
      postes,
      dominant,
    };
  });
  const parTotal = [...lignes].sort((a, b) => b.total - a.total);
  const gagnant = parTotal[0];
  const rival = parTotal[1];
  if (!gagnant || !gagnant.dominant) return null;
  if (rival && Math.abs(gagnant.total - rival.total) < ECART_EURO) return null;
  const choix = lignes.length === 1
    ? gagnant.postes.map((poste) => ({
        id: `${gagnant.cle}:${poste.id}`,
        texte: `${gagnant.libelle} — ${poste.libelle} — total ${formatEuros(gagnant.total)}`,
      }))
    : choixPlusieursPannes(gagnant, parTotal.slice(1, 3));
  return nouveauQcm({
    id: "cout",
    famille: "cout",
    enonce: "Quelle est la panne la plus chère de la semaine, et quel poste domine son coût ?",
    choix,
    reponse: `${gagnant.cle}:${gagnant.dominant.id}`,
  });
}

function qcmAligne(ctx: ContexteLecture): QcmLecture | null {
  if (!preuveFaite("aligne", ctx)) return null;
  if (Math.abs(ctx.photo.aLigne - ctx.photo.produitAo) < SEUIL_LECTURE_PT - 1e-9) return null;
  return nouveauQcm({
    id: "aligne",
    famille: "aligne",
    enonce: "Entre A_ligne et le produit des Ao, quel chiffre est strictement le plus bas ?",
    choix: [
      { id: "aligne", texte: `A_ligne (${formatPourcent(ctx.photo.aLigne)})` },
      { id: "produit", texte: `Produit des Ao (${formatPourcent(ctx.photo.produitAo)})` },
    ],
    reponse: ctx.photo.aLigne < ctx.photo.produitAo ? "aligne" : "produit",
  });
}

function choixPlusieursPannes(
  gagnant: LigneCout,
  autres: readonly LigneCout[],
): ChoixLecture[] {
  const mauvais = gagnant.postes
    .filter((poste) => poste.id !== gagnant.dominant?.id)
    .sort((a, b) => b.montant - a.montant)[0];
  const choix: ChoixLecture[] = [
    {
      id: `${gagnant.cle}:${gagnant.dominant?.id ?? "perte"}`,
      texte: `${gagnant.libelle} — ${gagnant.dominant?.libelle ?? ""} — total ${formatEuros(gagnant.total)}`,
    },
  ];
  if (mauvais) {
    choix.push({
      id: `${gagnant.cle}:${mauvais.id}`,
      texte: `${gagnant.libelle} — ${mauvais.libelle} — total ${formatEuros(gagnant.total)}`,
    });
  }
  for (const autre of autres) {
    const poste = autre.dominant?.libelle ?? "postes à égalité";
    const suffixe = autre.dominant ? autre.dominant.id : "egalite";
    choix.push({
      id: `${autre.cle}:${suffixe}`,
      texte: `${autre.libelle} — ${poste} — total ${formatEuros(autre.total)}`,
    });
  }
  return choix;
}

interface PosteCout {
  id: "mo" | "pieces" | "perte";
  libelle: string;
  montant: number;
}

interface LigneCout {
  cle: string;
  libelle: string;
  total: number;
  postes: PosteCout[];
  dominant: PosteCout | null;
}

function postesCout(ev: EvenementLecture): PosteCout[] {
  return [
    { id: "mo", libelle: "la main-d'œuvre", montant: ev.cout_main_oeuvre_eur + ev.cout_sous_traitance_eur },
    { id: "pieces", libelle: "les pièces", montant: ev.cout_pieces_eur },
    { id: "perte", libelle: "la perte de production", montant: ev.cout_arret_production_eur },
  ];
}

function heuresHorsReparation(evenements: readonly EvenementLecture[], equipement: string): { detection: number; attente: number; remise: number } {
  const heures = { detection: 0, attente: 0, remise: 0 };
  for (const ev of evenements) {
    if (ev.id_equipement !== equipement || !ev.type_maintenance.startsWith("corrective") || ev.hors_temps_ouverture) continue;
    heures.detection += ev.duree_detection_h;
    heures.attente += ev.duree_attente_logistique_h;
    heures.remise += ev.duree_remise_en_service_h;
  }
  return heures;
}

function texteHorsReparation(heures: { detection: number; attente: number; remise: number }): string {
  const base = "Le temps hors réparation active (attente de pièce, diagnostic ou détection, logistique ou administratif)";
  const postes = [
    { h: heures.detection, lib: "le diagnostic ou la détection" },
    { h: heures.attente, lib: "l'attente de pièce" },
    { h: heures.remise, lib: "la logistique ou l'administratif" },
  ].sort((a, b) => b.h - a.h);
  const premier = postes[0];
  const second = postes[1];
  if (!premier || !second || premier.h <= ECART_HEURE || premier.h - second.h < ECART_POINT_MACHINE) return base;
  return `${base}, surtout ${premier.lib} (${formatHeures(premier.h)})`;
}

function nomMachine(id: string): string {
  const designation = usine.equipements.find((eq) => eq.id_equipement === id)?.designation ?? id;
  return designation.split(/[\s(]/)[0] || id;
}
