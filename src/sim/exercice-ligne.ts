import historique from "../../reference/historique_pannes.json";
import type { EvenementCalcul } from "./types";
import { indicateursEquipement } from "./indicateurs";
import { ORDRE_LIGNE, type PhotoLigne } from "./ligne-n2";
import { usine } from "./usine";

/**
 * Corrigé d'exercice inchangé (cadrage § 6.3 et § 6.4).
 * Les indicateurs machines viennent de l'historique. Les chiffres de production
 * du TRS sont ceux du corrigé (changements de format et allure), pas une resimulation.
 */
export const EXERCICE_LIGNE = {
  tr: 800,
  changementsFormatH: 40,
  productionRealisee: 5_400_000,
  productionBonne: 5_292_000,
  cadence: 10_000,
} as const;

interface EvenementHistorique extends EvenementCalcul {
  cout_arret_production_eur: number;
  nb_rebuts_bouteilles: number;
  cout_rebuts_eur: number;
}

const evenements = historique as EvenementHistorique[];

export function photoExerciceLigne(): PhotoLigne {
  const tr = EXERCICE_LIGNE.tr;
  const parMachine: PhotoLigne["parMachine"] = {};
  let sommeTA = 0;
  let produit = 1;
  for (const id of ORDRE_LIGNE) {
    const ind = indicateursEquipement(evenements, id, tr);
    parMachine[id] = ind;
    sommeTA += ind.sommeTA;
    produit *= ind.Ao / 100;
  }
  const tf = tr - sommeTA - EXERCICE_LIGNE.changementsFormatH;
  const cadence = EXERCICE_LIGNE.cadence;
  const produites = EXERCICE_LIGNE.productionRealisee;
  const bonnes = EXERCICE_LIGNE.productionBonne;
  const tn = produites / cadence;
  const tu = bonnes / cadence;
  const dispo = (tf / tr) * 100;
  const tp = (tn / tf) * 100;
  const tq = (tu / tn) * 100;
  const trs = (tu / tr) * 100;
  const taux = usine.couts.penalite_arret_goulot_eur_par_h;
  return {
    tr,
    parMachine,
    sommeTA,
    heuresCoupure: 0,
    heuresArretLigne: sommeTA,
    aLigne: ((tr - sommeTA) / tr) * 100,
    produitAo: produit * 100,
    tf,
    cadence,
    produites,
    rebuts: produites - bonnes,
    bonnes,
    do: dispo,
    tp,
    tq,
    trs,
    moyenneTaux: (dispo + tp + tq) / 3,
    coutArret: sommeTA * taux,
    rebutsEur: evenements.reduce((somme, ev) => somme + (ev.cout_rebuts_eur ?? 0), 0),
  };
}
