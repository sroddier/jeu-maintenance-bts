import { technicienParId } from "./niveau2-regles";

/**
 * Compétences mécanique et électricité du niveau 2.
 * Les jauges et les mini-défis sont cosmétiques : ils ne changent ni les 18 / 5 / 2,
 * ni l'enveloppe, ni les durées. Le +25 % hors spécialité et le +0,25 h de diagnostic
 * restent les seuls effets de temps déjà en place.
 */
export type DomaineCompetence = "mecanique" | "electrique";

export interface EtatCompetences {
  /** Diagnostics justes du premier coup (famille et mode). */
  diagnosticsMeca: number;
  diagnosticsElec: number;
  /** Mini-défis réussis. */
  defis: string[];
}

export interface FicheTechnicien {
  id: string;
  prenom: string;
  /** Absent pour Wissam : le cadrage ne lui donne pas de nom de famille. */
  nom: string | null;
  specialite: DomaineCompetence;
  niveauMeca: 1 | 2 | 3;
  niveauElec: 1 | 2 | 3;
  habilitation: string;
  pointsForts: string;
  /** Outils dont la quête, une fois réussie, s'affiche sur cette fiche. */
  outils: readonly string[];
}

export interface MiniDefi {
  id: string;
  domaine: DomaineCompetence;
  titre: string;
  enonce: string;
  choix: readonly { id: string; texte: string }[];
  reponse: string;
  indice: string;
  correction: string;
}

export const FICHES_TECHNICIENS: readonly FicheTechnicien[] = [
  {
    id: "sofia",
    prenom: "Sofia",
    nom: "Martins",
    specialite: "electrique",
    niveauMeca: 1,
    niveauElec: 3,
    habilitation: "BR",
    pointsForts: "Consignation NF C18-510, VAT, sondes de niveau et variateurs.",
    outils: ["O-VAT", "O-CONS", "O-ETAL", "O-MULTI"],
  },
  {
    id: "lucas",
    prenom: "Lucas",
    nom: "Garnier",
    specialite: "mecanique",
    niveauMeca: 3,
    niveauElec: 1,
    habilitation: "aucune habilitation électrique",
    pointsForts: "Pneumatique, couples de serrage, joints et vannes.",
    outils: ["O-DYN", "O-PALAN"],
  },
  {
    id: "wissam",
    prenom: "Wissam",
    nom: null,
    specialite: "mecanique",
    niveauMeca: 2,
    niveauElec: 1,
    habilitation: "aucune habilitation électrique",
    pointsForts: "Levage au palan, contrôle d'usure, chaîne et brosse.",
    outils: ["O-DYN", "O-PALAN"],
  },
];

/** Les 6 quêtes existantes : le domaine sert seulement à la jauge. Leurs textes ne sont pas ici. */
export const DOMAINE_QUETE: Readonly<Record<string, DomaineCompetence>> = {
  "O-DYN": "mecanique",
  "O-PALAN": "mecanique",
  "O-ETAL": "electrique",
  "O-VAT": "electrique",
  "O-CONS": "electrique",
  "O-MULTI": "electrique",
};

const ORDRE = "ordre";
const AUTRE = "autre";
const MAUVAIS = "mauvais";

export const MINI_DEFIS: readonly MiniDefi[] = [
  {
    id: "consignation-elec",
    domaine: "electrique",
    titre: "Consignation électrique",
    enonce: "Consignation NF C18-510 avant d'ouvrir une armoire. Quel ordre suis-tu ?",
    choix: [
      { id: ORDRE, texte: "Séparation, puis condamnation, puis identification, puis VAT avec gants isolants et écran facial." },
      { id: AUTRE, texte: "VAT d'abord, puis séparation si la tension est encore là." },
      { id: MAUVAIS, texte: "Machine à l'arrêt : ouvrir l'armoire, la tension est déjà coupée." },
    ],
    reponse: ORDRE,
    indice: "On sépare, on condamne, on identifie, puis seulement on vérifie l'absence de tension au VAT, avec les EPI.",
    correction: "Ordre NF C18-510 : Séparation → Condamnation → Identification → VAT, avec gants isolants et écran facial.",
  },
  {
    id: "vat",
    domaine: "electrique",
    titre: "Geste VAT",
    enonce: "Comment vérifier l'absence de tension ?",
    choix: [
      { id: ORDRE, texte: "Auto-test du VAT, mesure au plus près de la zone, auto-test du VAT à nouveau. Le multimètre ne remplace pas le VAT." },
      { id: AUTRE, texte: "Mesure au multimètre en voltmètre : c'est équivalent au VAT." },
      { id: MAUVAIS, texte: "Une seule mesure au VAT, sans auto-test." },
    ],
    reponse: ORDRE,
    indice: "Le VAT s'auto-teste avant et après la mesure. Un multimètre n'est pas un VAT.",
    correction: "Auto-test → mesure → auto-test. Le multimètre ne tient pas lieu de VAT (NF C18-510).",
  },
  {
    id: "console-con-m1",
    domaine: "electrique",
    titre: "Console CON-M1",
    enonce: "Le convoyeur s'est arrêté sur un défaut. Premier geste ?",
    choix: [
      { id: ORDRE, texte: "Lire le code défaut sur la console du variateur ou de la carte d'entrées/sorties avant d'agir." },
      { id: AUTRE, texte: "Remplacer le variateur tout de suite." },
      { id: MAUVAIS, texte: "Reset sans lire le code." },
    ],
    reponse: ORDRE,
    indice: "CON-M1 se lit d'abord à la console : variateur ou carte E/S.",
    correction: "Lire le défaut console (variateur ou carte E/S) avant de remplacer ou de réarmer.",
  },
  {
    id: "etalon-rem-m2",
    domaine: "electrique",
    titre: "Étalon REM-M2",
    enonce: "La sonde de niveau a été remplacée. Comment valider le réglage ?",
    choix: [
      { id: ORDRE, texte: "Comparer le niveau réel à l'étalon, ajuster, puis contrôler des bouteilles." },
      { id: AUTRE, texte: "Se fier à l'affichage automate s'il n'est plus en défaut." },
      { id: MAUVAIS, texte: "Relancer et attendre le contrôle en bout de ligne." },
    ],
    reponse: ORDRE,
    indice: "Sans niveau connu, une sonde dérivée peut encore afficher une valeur cohérente.",
    correction: "Étalon REM-M2 : comparer le niveau réel, ajuster, contrôler des bouteilles.",
  },
  {
    id: "purge-sou-m2",
    domaine: "mecanique",
    titre: "Purge air 40 bar",
    enonce: "Fuite ou blocage sur la vanne haute pression. Avant d'ouvrir ?",
    choix: [
      { id: ORDRE, texte: "Purger l'air 40 bar et vérifier l'absence de pression avant d'ouvrir la vanne." },
      { id: AUTRE, texte: "Desserrer la vanne pendant que le circuit est encore à 40 bar." },
      { id: MAUVAIS, texte: "Couper seulement l'électrique : l'air n'a pas besoin d'être purgé." },
    ],
    reponse: ORDRE,
    indice: "SOU-M2 est sous air 40 bar. On purge et on vérifie la pression avant d'ouvrir.",
    correction: "Purger l'air 40 bar et contrôler l'absence de pression, puis seulement ouvrir.",
  },
  {
    id: "consignation-meca",
    domaine: "mecanique",
    titre: "Consignation mécanique",
    enonce: "Consignation d'une énergie mécanique (air, charge, organe mobile). Quel geste ?",
    choix: [
      { id: ORDRE, texte: "Séparer l'énergie, condamner la commande, vérifier l'arrêt mécanique avant d'intervenir." },
      { id: AUTRE, texte: "Caler l'organe à la main et intervenir tout de suite." },
      { id: MAUVAIS, texte: "La consignation ne concerne que l'électricité." },
    ],
    reponse: ORDRE,
    indice: "L'air et la charge sont des énergies. On les sépare, on condamne, on vérifie l'arrêt.",
    correction: "Séparer l'énergie mécanique, condamner, vérifier l'arrêt avant d'intervenir.",
  },
  {
    id: "cle-dyn",
    domaine: "mecanique",
    titre: "Clé dynamométrique",
    enonce: "Un couple est indiqué sur la gamme (O-DYN). Que fais-tu ?",
    choix: [
      { id: ORDRE, texte: "Régler la clé dynamométrique au couple de la gamme et s'arrêter au déclic." },
      { id: AUTRE, texte: "Serrer à fond avec une clé ordinaire." },
      { id: MAUVAIS, texte: "Continuer un quart de tour après le déclic." },
    ],
    reponse: ORDRE,
    indice: "O-DYN : le couple de la gamme, et on s'arrête au déclic.",
    correction: "Régler O-DYN au couple de la gamme, serrer jusqu'au déclic, s'arrêter.",
  },
  {
    id: "palan",
    domaine: "mecanique",
    titre: "Palan",
    enonce: "Motoréducteur de l'ordre de 80 à 150 kg. Comment le lever (O-PALAN) ?",
    choix: [
      { id: ORDRE, texte: "Palan et potence, CMU 250 kg et VGP à jour, personne jamais sous la charge." },
      { id: AUTRE, texte: "À deux, à la main." },
      { id: MAUVAIS, texte: "Rester sous la charge pour la guider pendant la montée." },
    ],
    reponse: ORDRE,
    indice: "O-PALAN : CMU 250 kg, vérification générale périodique, et personne sous la charge.",
    correction: "Palan de CMU 250 kg, VGP à jour, élingage prévu, jamais personne sous la charge.",
  },
  {
    id: "usure",
    domaine: "mecanique",
    titre: "Contrôle d'usure",
    enonce: "Chaîne, lame ou brosse : quand dis-tu qu'il faut remplacer ?",
    choix: [
      { id: ORDRE, texte: "Jauge d'allongement autour de 2 % sur la chaîne, ou lame et brosse usées au contrôle." },
      { id: AUTRE, texte: "Dès le premier bruit, sans mesure." },
      { id: MAUVAIS, texte: "Jamais : on retend toujours, sans seuil." },
    ],
    reponse: ORDRE,
    indice: "L'allongement de chaîne se juge vers 2 %. La lame et la brosse se contrôlent, elles ne se devinent pas.",
    correction: "Allongement d'environ 2 % à la jauge, et contrôle d'usure de la lame ou de la brosse.",
  },
];

const PAR_DEFI = new Map(MINI_DEFIS.map((defi) => [defi.id, defi]));

/** Premier mini-défi encore ouvert pour ce mode, du plus spécifique au plus général. */
const DEFIS_PAR_MODE: Readonly<Record<string, readonly string[]>> = {
  "SOU-M1": ["consignation-elec", "vat"],
  "SOU-M2": ["purge-sou-m2", "consignation-meca", "cle-dyn"],
  "REM-M1": ["consignation-meca", "usure"],
  "REM-M2": ["etalon-rem-m2", "consignation-elec"],
  "REM-M3": ["palan", "cle-dyn", "consignation-meca"],
  "BOU-M1": ["cle-dyn", "consignation-meca"],
  "BOU-M2": ["consignation-meca"],
  "ETI-M1": ["consignation-elec", "vat"],
  "ETI-M2": ["usure", "consignation-meca"],
  "FAR-M1": ["vat", "consignation-elec"],
  "FAR-M2": ["usure", "consignation-meca"],
  "CON-M1": ["console-con-m1", "vat", "consignation-elec"],
  "CON-M2": ["usure", "consignation-meca"],
};

export function competencesInitiales(): EtatCompetences {
  return { diagnosticsMeca: 0, diagnosticsElec: 0, defis: [] };
}

export function defiParId(id: string): MiniDefi {
  const defi = PAR_DEFI.get(id);
  if (!defi) throw new Error(`Mini-défi inconnu : ${id}`);
  return defi;
}

export function defiPropose(modeId: string, dejaFaits: readonly string[]): string | null {
  const liste = DEFIS_PAR_MODE[modeId] ?? [];
  return liste.find((id) => !dejaFaits.includes(id)) ?? null;
}

export function ficheTechnicien(id: string): FicheTechnicien {
  const fiche = FICHES_TECHNICIENS.find((item) => item.id === id);
  if (!fiche) throw new Error(`Technicien inconnu : ${id}`);
  return fiche;
}

export function nomTechnicien(fiche: FicheTechnicien): string {
  return fiche.nom ? `${fiche.prenom} ${fiche.nom}` : fiche.prenom;
}

/** Null s'il n'y a pas encore de technicien choisi. Un spécialiste dans l'équipe suffit. */
export function texteAffectation(
  specialiteMode: DomaineCompetence,
  techniciens: readonly string[],
): "spécialiste" | "hors spécialité +25 %" | null {
  if (techniciens.length === 0) return null;
  const specialiste = techniciens.some((id) => technicienParId(id).specialite === specialiteMode);
  return specialiste ? "spécialiste" : "hors spécialité +25 %";
}

export function pointsJauge(
  domaine: DomaineCompetence,
  competences: EtatCompetences,
  debloques: readonly string[],
): number {
  const quetes = debloques.filter((id) => DOMAINE_QUETE[id] === domaine).length;
  const defis = competences.defis.filter((id) => PAR_DEFI.get(id)?.domaine === domaine).length;
  const diagnostics = domaine === "mecanique" ? competences.diagnosticsMeca : competences.diagnosticsElec;
  return quetes + defis + diagnostics;
}

/** Quêtes du domaine + mini-défis du domaine + au plus un diagnostic juste par semaine. */
export function plafondJauge(domaine: DomaineCompetence): number {
  const quetes = Object.values(DOMAINE_QUETE).filter((item) => item === domaine).length;
  const defis = MINI_DEFIS.filter((item) => item.domaine === domaine).length;
  return quetes + defis + 8;
}

export function competencesValides(etat: EtatCompetences | undefined): etat is EtatCompetences {
  if (!etat || !Array.isArray(etat.defis)) return false;
  if (typeof etat.diagnosticsMeca !== "number" || typeof etat.diagnosticsElec !== "number") return false;
  return etat.defis.every((id) => PAR_DEFI.has(id));
}
