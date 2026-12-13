import { formatEuros, formatNombre, formatPourcent } from "./format";
import { parserNombre } from "./saisie";

export interface ChampCalcul {
  id: string;
  libelle: string;
  attendu: number;
  essais: number;
  resolu: boolean;
  correctionAffichee: boolean;
  valeurSaisie: number | null;
  dernierMessage: string | null;
  /** Vrai tant que le badge de l'indicateur manque : le jeu a inscrit la valeur. */
  rempliParLeJeu: boolean;
  /**
   * Preuve déjà faite : la GMAO inscrit la valeur.
   * Ce champ ne recompte pas dans les 18 points (la preuve a déjà été notée).
   */
  gmaoAuto: boolean;
}

export const MENTION_REMPLI_PAR_LE_JEU = "Rempli par le jeu";
export const MENTION_PREUVE_GMAO = "Preuve validée — GMAO";

export interface ContexteCalcul {
  attendu: number;
  /** Présents pour reconnaître les confusions classiques. */
  ao?: number;
  ai?: number;
  produitDisponibilites?: number;
  moyenneTaux?: number;
  heuresArret?: number;
  tauxHoraire?: number;
  rebutsEur?: number;
}

export interface EvaluationCalcul {
  ok: boolean;
  valeur: number | null;
  indice: string;
  correction: string;
}

export function toleranceChamp(id: string): number {
  if (id.startsWith("ai-") || id === "aligne") return 0.1;
  if (id === "cout-arret") return 1;
  return 0.05;
}

export function evaluerCalcul(id: string, raw: string, ctx: ContexteCalcul): EvaluationCalcul {
  const correction = messageCorrection(id, ctx);
  const valeur = parserNombre(raw);
  if (valeur === null) {
    return {
      ok: false,
      valeur: null,
      indice: "Saisis un nombre. La virgule et le point sont acceptés, l'unité est inutile.",
      correction,
    };
  }
  const tol = toleranceChamp(id);
  if (id !== "cout-arret" && valeur >= 0 && valeur <= 1.5 && ctx.attendu >= 2 && Math.abs(valeur * 100 - ctx.attendu) <= tol) {
    return {
      ok: false,
      valeur,
      indice: `Tu as saisi une fraction. Écris le pourcentage : ${formatPourcent(ctx.attendu)}.`,
      correction,
    };
  }
  if (Math.abs(valeur - ctx.attendu) <= tol + 1e-9) {
    return { ok: true, valeur, indice: "Juste.", correction };
  }
  return { ok: false, valeur, indice: indiceCible(id, valeur, ctx), correction };
}

function indiceCible(id: string, saisi: number, ctx: ContexteCalcul): string {
  if (id.startsWith("ai-") && ctx.ao !== undefined && proche(saisi, ctx.ao, 0.2) && !proche(ctx.attendu, ctx.ao, 0.1)) {
    return "Cette valeur est l'Ao. L'Ai ne compte que la réparation active : Ai = MTBF / (MTBF + MTTR).";
  }
  if (id.startsWith("ao-") && ctx.ai !== undefined && ctx.ai !== null && proche(saisi, ctx.ai, 0.2) && !proche(ctx.attendu, ctx.ai, 0.05)) {
    return "Cette valeur est l'Ai, calculée avec le MTTR. L'Ao compte tout le temps d'arrêt : Ao = (Tr − ΣTA) / Tr.";
  }
  if (id === "aligne" && ctx.produitDisponibilites !== undefined && proche(saisi, ctx.produitDisponibilites, 0.3)) {
    return "Le produit des disponibilités n'est qu'une approximation. En série, sans chevauchement : A_ligne = (Tr − ΣTA de toutes les machines) / Tr.";
  }
  if (id === "trs" && ctx.moyenneTaux !== undefined && proche(saisi, ctx.moyenneTaux, 0.3)) {
    return "La moyenne de Do, Tp et Tq n'est pas le TRS. TRS = Do × Tp × Tq = Tu / Tr.";
  }
  if (id === "cout-arret" && ctx.rebutsEur !== undefined && proche(saisi, ctx.attendu + ctx.rebutsEur, Math.max(2, ctx.rebutsEur))) {
    return "Les rebuts ne sont pas dans le coût d'arrêt. Coût d'arrêt = heures d'arrêt de ligne × 1 200 €.";
  }
  if (id === "cout-arret" && ctx.heuresArret !== undefined && ctx.tauxHoraire !== undefined) {
    return `Coût d'arrêt = ${formatNombre(ctx.heuresArret, 2)} h × ${formatEuros(ctx.tauxHoraire)}. La coupure électrique compte dans ces heures, pas dans le ΣTA des machines.`;
  }
  if (id.startsWith("ai-")) return "Ai = MTBF / (MTBF + MTTR), en %. Tolérance : ±0,1 point.";
  if (id.startsWith("ao-") || id === "aligne" || id === "do") return "Disponibilité = temps bon ou temps de fonctionnement / Tr, en %.";
  if (id === "tp") return "Tp = Tn / Tf. Tn = production réalisée / cadence du goulot.";
  if (id === "tq") return "Tq = Tu / Tn. Tu = bouteilles bonnes / cadence du goulot.";
  if (id === "trs") return "TRS = Tu / Tr = Do × Tp × Tq.";
  return messageCorrection(id, ctx);
}

function messageCorrection(id: string, ctx: ContexteCalcul): string {
  if (id === "cout-arret") return `Coût d'arrêt = ${formatEuros(ctx.attendu)}.`;
  const nom = libelleCourt(id);
  return `${nom} = ${formatPourcent(ctx.attendu)}.`;
}

function libelleCourt(id: string): string {
  if (id.startsWith("ai-")) return `Ai ${id.slice(3)}`;
  if (id.startsWith("ao-")) return `Ao ${id.slice(3)}`;
  if (id === "aligne") return "A_ligne";
  if (id === "cout-arret") return "Coût d'arrêt";
  return id.toUpperCase();
}

function proche(a: number, b: number, marge: number): boolean {
  return Math.abs(a - b) <= marge;
}

export function nouveauChampCalcul(id: string, libelle: string, attendu: number): ChampCalcul {
  return {
    id,
    libelle,
    attendu,
    essais: 0,
    resolu: false,
    correctionAffichee: false,
    valeurSaisie: null,
    dernierMessage: null,
    rempliParLeJeu: false,
    gmaoAuto: false,
  };
}

export function creditCalcul(champ: ChampCalcul): number {
  if (!champ.resolu || champ.correctionAffichee) return 0;
  return champ.essais === 0 ? 1 : 0.5;
}
