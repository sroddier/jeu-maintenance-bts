import type { Indicateurs } from "./types";
import { indicateursEquipement } from "./indicateurs";
import { cadenceLigne, idGoulot } from "./niveau2-regles";
import { usine } from "./usine";

/** Ordre du flux, pas l'ordre du fichier. */
export const ORDRE_LIGNE = ["SOU", "CON", "REM", "BOU", "ETI", "FAR"] as const;

export interface PhotoLigne {
  tr: number;
  parMachine: Record<string, Indicateurs>;
  sommeTA: number;
  heuresCoupure: number;
  heuresArretLigne: number;
  aLigne: number;
  produitAo: number;
  tf: number;
  cadence: number;
  produites: number;
  rebuts: number;
  bonnes: number;
  do: number;
  tp: number;
  tq: number;
  trs: number;
  moyenneTaux: number;
  coutArret: number;
  rebutsEur: number;
}

export interface EvenementPhoto {
  id_equipement: string;
  type_maintenance: string;
  hors_temps_ouverture: boolean;
  duree_arret_totale_h: number;
  duree_reparation_active_h: number;
  duree_attente_logistique_h: number;
  cout_direct_eur: number;
  cout_indirect_eur: number;
  cout_total_eur: number;
  cout_arret_production_eur: number;
  nb_rebuts_bouteilles: number;
  cout_rebuts_eur: number;
}

export function photoLigne(evenements: readonly EvenementPhoto[], tr: number): PhotoLigne {
  if (tr <= 0) throw new Error("Tr doit être strictement positif");
  const parMachine: Record<string, Indicateurs> = {};
  let sommeTA = 0;
  let produit = 1;
  for (const id of ORDRE_LIGNE) {
    const ind = indicateursEquipement(evenements, id, tr);
    parMachine[id] = ind;
    sommeTA += ind.sommeTA;
    produit *= ind.Ao / 100;
  }
  const coupures = evenements.filter((ev) => ev.type_maintenance === "arret_induit_externe" && !ev.hors_temps_ouverture);
  const heuresCoupure = coupures.reduce((somme, ev) => somme + ev.duree_arret_totale_h, 0);
  const tf = Math.max(0, tr - sommeTA - heuresCoupure);
  const cadence = cadenceLigne();
  const produites = cadence * tf;
  const rebuts = evenements.reduce((somme, ev) => somme + ev.nb_rebuts_bouteilles, 0);
  const bonnes = Math.max(0, produites - rebuts);
  const aLigne = ((tr - sommeTA) / tr) * 100;
  const dispo = (tf / tr) * 100;
  const tp = tf > 0 ? 100 : 0;
  const tq = produites > 0 ? (bonnes / produites) * 100 : 100;
  const trs = (bonnes / cadence / tr) * 100;
  const coutArret = evenements.reduce((somme, ev) => somme + ev.cout_arret_production_eur, 0);
  const rebutsEur = evenements.reduce((somme, ev) => somme + ev.cout_rebuts_eur, 0);
  return {
    tr,
    parMachine,
    sommeTA,
    heuresCoupure,
    heuresArretLigne: sommeTA + heuresCoupure,
    aLigne,
    produitAo: produit * 100,
    tf,
    cadence,
    produites,
    rebuts,
    bonnes,
    do: dispo,
    tp,
    tq,
    trs,
    moyenneTaux: (dispo + tp + tq) / 3,
    coutArret,
    rebutsEur,
  };
}

export function aoGoulot(photo: PhotoLigne): number {
  return photo.parMachine[idGoulot()]?.Ao ?? 0;
}

export function penaliteHoraire(): number {
  return usine.couts.penalite_arret_goulot_eur_par_h;
}
