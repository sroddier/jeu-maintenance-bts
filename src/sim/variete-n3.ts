/**
 * Progression hebdomadaire du niveau 3, semaines 1 à 8.
 * Le préventif du samedi du niveau 2 reste disponible (0 ou 1 action).
 */
export interface TacheN3 {
  tour: number;
  id: string;
  titre: string;
  enonce: string;
}

export const TACHES_N3: readonly TacheN3[] = [
  {
    tour: 1,
    id: "briefing",
    titre: "Zéro rupture sur les critiques",
    enonce:
      "Inventaire des 7 pièces critiques. Achat obligatoire de l'analyseur O-VIB. Commande initiale de P-REM-03 (stock 0, délai 3 semaines) et suivi de P-REM-04.",
  },
  {
    tour: 2,
    id: "pc",
    titre: "Point de commande",
    enonce: "Formation F9, preuve unique (PC d'une critique) puis réglage des 6 autres PC. La GMAO affiche c, D et R.",
  },
  {
    tour: 3,
    id: "vibratoire",
    titre: "Première ronde vibratoire",
    enonce: "Ronde O-VIB sur REM-M3, machine en marche, et formation F11 (mesure, courbe, tendance).",
  },
  {
    tour: 4,
    id: "consignation",
    titre: "Consignation « les deux »",
    enonce: "Mise en scène guidée : séparation, condamnation, identification et dissipation, VAT et vérification.",
  },
  {
    tour: 5,
    id: "fournisseur",
    titre: "Retard ou pièce fausse",
    enonce: "Si E03 ou E04 n'a pas encore été tiré, l'événement est forcé. Arbitrage : express +50 % ou attendre.",
  },
  {
    tour: 6,
    id: "possession",
    titre: "Coût de possession",
    enonce: "Formation F10 : surstocker P-REM-04 coûte 23 €/semaine (184 € / 8 semaines) contre 64 800 € de casse.",
  },
  {
    tour: 7,
    id: "conditionnel",
    titre: "Tendance REM-M3",
    enonce:
      "La courbe approche le seuil. Intervention programmée le samedi (22 h·homme, 3 techniciens, palan + clé dynamo) ou attendre.",
  },
  {
    tour: 8,
    id: "bilan",
    titre: "Bilan final",
    enonce: "Étoiles, condition de passage (aucune rupture critique non excusée) et badge Pilote.",
  },
];

export function tacheN3DuTour(tour: number): TacheN3 | null {
  return TACHES_N3.find((item) => item.tour === tour) ?? null;
}
