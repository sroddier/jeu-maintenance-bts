import type { PointCourbeVib } from "../sim/vibratoire-n3";
import { SEUIL_ALERTE_MM_S, SEUIL_CRITIQUE_MM_S } from "../sim/vibratoire-n3";

const LARGEUR = 640;
const HAUTEUR = 280;
const MARGE = { haut: 18, droite: 18, bas: 36, gauche: 44 };
const Y_MAX = 8;

/** Courbe de tendance REM-M3 : points mesurés, seuils 4,5 / 7,1 mm/s, rondes oubliées. */
export function htmlCourbeVibratoire(courbe: readonly PointCourbeVib[], semaineCourante: number): string {
  const plotW = LARGEUR - MARGE.gauche - MARGE.droite;
  const plotH = HAUTEUR - MARGE.haut - MARGE.bas;
  const xDe = (semaine: number) => MARGE.gauche + ((semaine - 1) / 7) * plotW;
  const yDe = (valeur: number) => MARGE.haut + (1 - Math.min(Y_MAX, Math.max(0, valeur)) / Y_MAX) * plotH;
  const yAlerte = yDe(SEUIL_ALERTE_MM_S);
  const yCritique = yDe(SEUIL_CRITIQUE_MM_S);
  const mesures = courbe.filter((point) => point.valeur !== null && !point.oubliee);
  const polyline = mesures
    .map((point) => `${xDe(point.semaine).toFixed(1)},${yDe(point.valeur ?? 0).toFixed(1)}`)
    .join(" ");
  const points = courbe
    .map((point) => {
      const x = xDe(point.semaine);
      if (point.oubliee || point.valeur === null) {
        const y = MARGE.haut + plotH / 2;
        return `<g class="vib-oubli">
          <line x1="${x - 5}" y1="${y - 5}" x2="${x + 5}" y2="${y + 5}" />
          <line x1="${x + 5}" y1="${y - 5}" x2="${x - 5}" y2="${y + 5}" />
          <title>Semaine ${point.semaine} : ronde oubliée</title>
        </g>`;
      }
      const y = yDe(point.valeur);
      const niveau = point.valeur + 1e-9 >= SEUIL_CRITIQUE_MM_S ? "critique" : point.valeur + 1e-9 >= SEUIL_ALERTE_MM_S ? "alerte" : "ok";
      return `<circle class="vib-point ${niveau}" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="5">
        <title>S${point.semaine} : ${point.valeur.toFixed(2)} mm/s</title>
      </circle>`;
    })
    .join("");
  const semaines = [1, 2, 3, 4, 5, 6, 7, 8]
    .map((semaine) => {
      const x = xDe(semaine);
      const actif = semaine === semaineCourante ? " courant" : "";
      return `<text class="vib-axe${actif}" x="${x.toFixed(1)}" y="${HAUTEUR - 12}" text-anchor="middle">S${semaine}</text>`;
    })
    .join("");
  const ticks = [0, 2, 4, 6, 8]
    .map((valeur) => {
      const y = yDe(valeur);
      return `<g>
        <line class="vib-grille" x1="${MARGE.gauche}" y1="${y.toFixed(1)}" x2="${LARGEUR - MARGE.droite}" y2="${y.toFixed(1)}" />
        <text class="vib-axe" x="${MARGE.gauche - 8}" y="${(y + 4).toFixed(1)}" text-anchor="end">${valeur}</text>
      </g>`;
    })
    .join("");
  return `<figure class="courbe-vib">
    <svg viewBox="0 0 ${LARGEUR} ${HAUTEUR}" role="img" aria-label="Tendance vibratoire REM-M3, seuils 4,5 et 7,1 mm/s">
      <rect class="vib-fond" x="${MARGE.gauche}" y="${MARGE.haut}" width="${plotW}" height="${plotH}" />
      ${ticks}
      <line class="vib-seuil alerte" x1="${MARGE.gauche}" y1="${yAlerte.toFixed(1)}" x2="${LARGEUR - MARGE.droite}" y2="${yAlerte.toFixed(1)}" />
      <text class="vib-seuil-lib alerte" x="${LARGEUR - MARGE.droite}" y="${(yAlerte - 4).toFixed(1)}" text-anchor="end">alerte 4,5</text>
      <line class="vib-seuil critique" x1="${MARGE.gauche}" y1="${yCritique.toFixed(1)}" x2="${LARGEUR - MARGE.droite}" y2="${yCritique.toFixed(1)}" />
      <text class="vib-seuil-lib critique" x="${LARGEUR - MARGE.droite}" y="${(yCritique - 4).toFixed(1)}" text-anchor="end">critique 7,1</text>
      ${polyline ? `<polyline class="vib-trace" points="${polyline}" />` : ""}
      ${points}
      ${semaines}
      <text class="vib-axe" x="14" y="${MARGE.haut + plotH / 2}" text-anchor="middle" transform="rotate(-90 14 ${MARGE.haut + plotH / 2})">mm/s RMS</text>
    </svg>
    <figcaption>Points mesurés en ronde. Une croix marque une ronde oubliée. Seuils : alerte 4,5 mm/s, critique 7,1 mm/s.</figcaption>
  </figure>`;
}
