import { urlPublic } from "../narration/images";
import type { EtatDiagnostic } from "../sim/diagnostic-n2";
import { usine } from "../sim/usine";

export const ILLUSTRATION_PANNE_LARGEUR = 1280;
export const ILLUSTRATION_PANNE_HAUTEUR = 720;

/** `REM-M1` → `panne-rem-m1.webp`, même convention que les autres images du dépôt. */
export function fichierIllustrationPanne(idMode: string): string {
  return `panne-${idMode.trim().toLowerCase()}.webp`;
}

export function cheminIllustrationPanne(idMode: string): string {
  return `assets/img/${fichierIllustrationPanne(idMode)}`;
}

/** Tant que le diagnostic n'est pas résolu, le nom du mode ne doit pas apparaître. */
export function diagnosticMasqueLeMode(
  diagnostic: Pick<EtatDiagnostic, "etape"> | null | undefined,
): boolean {
  return Boolean(diagnostic && diagnostic.etape !== "resolu");
}

function nomCourtEquipement(eqId: string): string {
  const designation = usine.equipements.find((eq) => eq.id_equipement === eqId)?.designation ?? eqId;
  return designation.split(/[\s(]/)[0] || eqId;
}

/**
 * Libellé d'accessibilité et de légende.
 * En diagnostic : symptôme / équipement uniquement.
 * Une fois le mode connu : désignation du mode et équipement.
 */
export function libelleIllustrationPanne(
  idMode: string,
  eqId: string,
  diagnostic: Pick<EtatDiagnostic, "etape"> | null | undefined = null,
): string {
  const equipement = nomCourtEquipement(eqId);
  if (diagnosticMasqueLeMode(diagnostic)) {
    return `Symptômes visibles · ${equipement}`;
  }
  const mode = usine.equipements.flatMap((eq) => eq.modes).find((item) => item.id_mode === idMode);
  if (mode) return `${mode.designation} · ${equipement}`;
  return `Symptômes visibles · ${equipement}`;
}

function esc(valeur: string): string {
  return valeur.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] ?? c);
}

export function htmlIllustrationPanne(
  idMode: string,
  eqId: string,
  diagnostic: Pick<EtatDiagnostic, "etape"> | null | undefined = null,
): string {
  const src = urlPublic(cheminIllustrationPanne(idMode));
  const alt = libelleIllustrationPanne(idMode, eqId, diagnostic);
  return `<figure class="illustration-panne">
    <img src="${esc(src)}" alt="${esc(alt)}" width="${ILLUSTRATION_PANNE_LARGEUR}" height="${ILLUSTRATION_PANNE_HAUTEUR}" loading="lazy" decoding="async">
    <figcaption>${esc(alt)}</figcaption>
  </figure>`;
}
