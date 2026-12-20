/**
 * Consignation bloquante du niveau 3 (NF C18-510 et ISO 14118).
 * Les 13 modes de usine.json portent tous un type : 6 électrique, 7 « les deux ».
 * « Intervenir » reste bloqué tant que le bon type n'est pas validé dans l'ordre.
 */
import type { ModeDefaillance } from "./types";
import { usine } from "./usine";

export type TypeConsignation = "electrique" | "mecanique" | "les_deux";

export type IdEtapeConsignation = "separation" | "condamnation" | "identification_dissipation" | "vat_verification";

export const ORDRE_ETAPES: readonly IdEtapeConsignation[] = [
  "separation",
  "condamnation",
  "identification_dissipation",
  "vat_verification",
];

export const MALUS_OUBLI_OU_TYPE = 5;
export const MALUS_ORDRE = 2;
export const PLAFOND_MALUS_SECURITE = 15;
export const GUIDAGES_CONSIGNATION = 2;
export const CONSIGNATIONS_BADGE = 5;

export interface EtapeConsignation {
  id: IdEtapeConsignation;
  rang: 1 | 2 | 3 | 4;
  titre: string;
  detail: string;
}

export interface SessionConsignation {
  modeId: string;
  typeRequis: TypeConsignation;
  typeChoisi: TypeConsignation | null;
  etapesFaites: IdEtapeConsignation[];
  validee: boolean;
  guidee: boolean;
  erreursOrdre: number;
  oubli: boolean;
  mauvaisType: boolean;
  propre: boolean;
}

export interface LigneJournalConsignation {
  tour: number;
  modeId: string;
  motif: "oubli" | "mauvais_type" | "ordre" | "validee";
  malus: number;
  texte: string;
}

export interface EtatConsignation {
  consignationsFaites: number;
  guidagesRestants: number;
  justesSansErreur: number;
  malusCumule: number;
  journal: LigneJournalConsignation[];
  badgeConsignateur: boolean;
  jaugeSecurite: number;
  session: SessionConsignation | null;
}

export interface ResultatConsignation {
  ok: boolean;
  bloque: boolean;
  malus: number;
  message: string;
  etat: EtatConsignation;
}

const LIBELLES: Record<TypeConsignation, Record<IdEtapeConsignation, { titre: string; detail: string }>> = {
  electrique: {
    separation: {
      titre: "Séparation",
      detail: "Séparer l'équipement de toutes les sources d'énergie électrique (NF C18-510).",
    },
    condamnation: {
      titre: "Condamnation et signalisation",
      detail: "Cadenasser l'organe de séparation et poser la signalisation.",
    },
    identification_dissipation: {
      titre: "Identification",
      detail: "Identifier l'ouvrage et le circuit à consigner.",
    },
    vat_verification: {
      titre: "VAT",
      detail: "Vérification d'absence de tension : auto-test, mesure, auto-test. EPI : gants isolants et écran facial.",
    },
  },
  mecanique: {
    separation: {
      titre: "Séparation / coupure",
      detail: "Couper les énergies mécaniques et pneumatiques (ISO 14118).",
    },
    condamnation: {
      titre: "Condamnation",
      detail: "Cadenas et signalisation sur les organes de coupure.",
    },
    identification_dissipation: {
      titre: "Dissipation / purge",
      detail: "Purger les énergies résiduelles (air 40 bar) et caler les organes.",
    },
    vat_verification: {
      titre: "Vérification",
      detail: "Manomètre à 0 bar, essai et immobilisation.",
    },
  },
  les_deux: {
    separation: {
      titre: "Séparation",
      detail: "Séparer l'électricité et couper les énergies mécaniques / pneumatiques.",
    },
    condamnation: {
      titre: "Condamnation",
      detail: "Cadenas et signalisation sur toutes les énergies.",
    },
    identification_dissipation: {
      titre: "Identification et dissipation / purge",
      detail: "Identifier le circuit électrique, purger l'air 40 bar et caler.",
    },
    vat_verification: {
      titre: "VAT et vérification",
      detail: "VAT (auto-test, mesure, auto-test) et contrôle mano 0 bar / immobilisation.",
    },
  },
};

export function etatConsignationInitial(): EtatConsignation {
  return {
    consignationsFaites: 0,
    guidagesRestants: GUIDAGES_CONSIGNATION,
    justesSansErreur: 0,
    malusCumule: 0,
    journal: [],
    badgeConsignateur: false,
    jaugeSecurite: 100,
    session: null,
  };
}

export function typeConsignationMode(mode: ModeDefaillance): TypeConsignation {
  const brut = mode.consignation;
  if (brut === "electrique" || brut === "mecanique" || brut === "les_deux") return brut;
  throw new Error(`Consignation absente ou inconnue pour ${mode.id_mode}`);
}

export function modesConsignation(source = usine): { id: string; type: TypeConsignation }[] {
  const liste: { id: string; type: TypeConsignation }[] = [];
  for (const eq of source.equipements) {
    for (const mode of eq.modes) liste.push({ id: mode.id_mode, type: typeConsignationMode(mode) });
  }
  return liste;
}

export function etapesPourType(type: TypeConsignation): EtapeConsignation[] {
  return ORDRE_ETAPES.map((id, index) => ({
    id,
    rang: (index + 1) as 1 | 2 | 3 | 4,
    titre: LIBELLES[type][id].titre,
    detail: LIBELLES[type][id].detail,
  }));
}

export function prochaineEtape(session: SessionConsignation): IdEtapeConsignation | null {
  if (session.validee) return null;
  return ORDRE_ETAPES[session.etapesFaites.length] ?? null;
}

export function consignationGuidee(etat: EtatConsignation): boolean {
  return etat.guidagesRestants > 0;
}

export function ouvrirConsignation(etat: EtatConsignation, mode: ModeDefaillance): EtatConsignation {
  const suivant = cloner(etat);
  suivant.session = {
    modeId: mode.id_mode,
    typeRequis: typeConsignationMode(mode),
    typeChoisi: null,
    etapesFaites: [],
    validee: false,
    guidee: consignationGuidee(suivant),
    erreursOrdre: 0,
    oubli: false,
    mauvaisType: false,
    propre: true,
  };
  return suivant;
}

export function choisirTypeConsignation(
  etat: EtatConsignation,
  type: TypeConsignation,
  tour: number,
): ResultatConsignation {
  const suivant = cloner(etat);
  const session = suivant.session;
  if (!session) return echec(suivant, "Aucune consignation n'est ouverte.");
  if (session.validee) return echec(suivant, "La consignation est déjà validée.");
  session.typeChoisi = type;
  if (type !== session.typeRequis) {
    session.mauvaisType = true;
    session.propre = false;
    const malus = appliquerMalus(suivant, MALUS_OUBLI_OU_TYPE);
    journaliser(suivant, tour, session.modeId, "mauvais_type", malus, `Mauvais type de consignation (${type} au lieu de ${session.typeRequis}).`);
    return {
      ok: false,
      bloque: true,
      malus,
      message: `Type incorrect. Ce mode exige une consignation « ${libelleType(session.typeRequis)} ». L'intervention reste bloquée.`,
      etat: suivant,
    };
  }
  return {
    ok: true,
    bloque: true,
    malus: 0,
    message: session.guidee
      ? "Sofia guide la consignation. Suis les 4 étapes dans l'ordre, sans malus d'ordre."
      : "Type retenu. Enchaîne les 4 étapes dans l'ordre.",
    etat: suivant,
  };
}

export function poserEtapeConsignation(
  etat: EtatConsignation,
  etape: IdEtapeConsignation,
  tour: number,
): ResultatConsignation {
  const suivant = cloner(etat);
  const session = suivant.session;
  if (!session) return echec(suivant, "Aucune consignation n'est ouverte.");
  if (!session.typeChoisi) return echec(suivant, "Choisis d'abord le type de consignation.");
  if (session.typeChoisi !== session.typeRequis) {
    return {
      ok: false,
      bloque: true,
      malus: 0,
      message: "Le type de consignation n'est pas le bon. Reprends avec le type exigé.",
      etat: suivant,
    };
  }
  if (session.validee) return echec(suivant, "La consignation est déjà validée.");
  const attendue = prochaineEtape(session);
  if (!attendue) return echec(suivant, "Toutes les étapes sont déjà posées.");
  if (etape !== attendue) {
    session.erreursOrdre += 1;
    session.propre = false;
    let malus = 0;
    if (!session.guidee) {
      malus = appliquerMalus(suivant, MALUS_ORDRE);
      journaliser(
        suivant,
        tour,
        session.modeId,
        "ordre",
        malus,
        `Erreur d'ordre : étape « ${etape} » au lieu de « ${attendue} ».`,
      );
    }
    const guide = session.guidee ? " Sofia rappelle l'ordre, sans malus pendant le guidage." : "";
    return {
      ok: false,
      bloque: true,
      malus,
      message: `Ordre incorrect. L'étape attendue est « ${libelleEtape(session.typeRequis, attendue)} ». Remets les étapes dans le bon ordre.${guide}`,
      etat: suivant,
    };
  }
  session.etapesFaites.push(etape);
  if (session.etapesFaites.length === ORDRE_ETAPES.length) {
    return validerSession(suivant, tour);
  }
  return {
    ok: true,
    bloque: true,
    malus: 0,
    message: `Étape ${session.etapesFaites.length}/4 validée.`,
    etat: suivant,
  };
}

/** Tentative d'intervenir sans consignation validée : −5, intervention toujours bloquée. */
export function tenterInterventionSansConsignation(etat: EtatConsignation, tour: number): ResultatConsignation {
  const suivant = cloner(etat);
  const session = suivant.session;
  if (session?.validee) {
    return { ok: true, bloque: false, malus: 0, message: "Consignation déjà validée.", etat: suivant };
  }
  if (session) {
    session.oubli = true;
    session.propre = false;
  }
  suivant.justesSansErreur = 0;
  const malus = appliquerMalus(suivant, MALUS_OUBLI_OU_TYPE);
  journaliser(
    suivant,
    tour,
    session?.modeId ?? "?",
    "oubli",
    malus,
    "Oubli de consignation : intervention tentée avant validation.",
  );
  return {
    ok: false,
    bloque: true,
    malus,
    message: "Consignation obligatoire. L'intervention reste bloquée tant que le bon type n'est pas validé dans l'ordre.",
    etat: suivant,
  };
}

export function interventionAutorisee(etat: EtatConsignation): boolean {
  return etat.session?.validee === true;
}

export function malusSecurite(etat: EtatConsignation): number {
  return Math.min(PLAFOND_MALUS_SECURITE, etat.malusCumule);
}

function validerSession(etat: EtatConsignation, tour: number): ResultatConsignation {
  const session = etat.session;
  if (!session) return echec(etat, "Aucune consignation n'est ouverte.");
  session.validee = true;
  etat.consignationsFaites += 1;
  if (etat.guidagesRestants > 0) etat.guidagesRestants -= 1;
  if (session.propre && !session.oubli && !session.mauvaisType && session.erreursOrdre === 0) {
    etat.justesSansErreur += 1;
    if (etat.justesSansErreur >= CONSIGNATIONS_BADGE) etat.badgeConsignateur = true;
  } else {
    etat.justesSansErreur = 0;
  }
  journaliser(etat, tour, session.modeId, "validee", 0, `Consignation ${session.typeRequis} validée.`);
  return {
    ok: true,
    bloque: false,
    malus: 0,
    message: "Consignation validée. L'intervention peut commencer.",
    etat,
  };
}

function appliquerMalus(etat: EtatConsignation, brut: number): number {
  const avant = etat.malusCumule;
  etat.malusCumule = Math.min(PLAFOND_MALUS_SECURITE, etat.malusCumule + brut);
  etat.jaugeSecurite = Math.max(0, 100 - etat.malusCumule);
  return etat.malusCumule - avant;
}

function journaliser(
  etat: EtatConsignation,
  tour: number,
  modeId: string,
  motif: LigneJournalConsignation["motif"],
  malus: number,
  texte: string,
): void {
  etat.journal.push({ tour, modeId, motif, malus, texte });
}

function libelleType(type: TypeConsignation): string {
  if (type === "electrique") return "électrique";
  if (type === "mecanique") return "mécanique / pneumatique";
  return "les deux";
}

function libelleEtape(type: TypeConsignation, etape: IdEtapeConsignation): string {
  return LIBELLES[type][etape].titre;
}

function echec(etat: EtatConsignation, message: string): ResultatConsignation {
  return { ok: false, bloque: true, malus: 0, message, etat };
}

function cloner(etat: EtatConsignation): EtatConsignation {
  return structuredClone(etat);
}
