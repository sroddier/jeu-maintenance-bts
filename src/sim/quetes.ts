/** Texte des QCM, copié tel quel depuis le fichier de l'expert (proposition retenue du 30/11/2026). */
export type Lettre = "A" | "B" | "C";
export interface OptionQuete { lettre: Lettre; texte: string; }
export interface QuestionQuete { enonce: string; options: readonly OptionQuete[]; bonne: Lettre; }
export interface QueteOutil { id: string; titre: string; facultative: boolean; questions: readonly [QuestionQuete, QuestionQuete]; }
export const QUETES: readonly QueteOutil[] = [
  {
    id: "O-DYN",
    titre: "O-DYN",
    facultative: false,
    questions: [
      {
        enonce: "Vis de la vanne HP (SOU-M2), couple indiqué sur la gamme. Que fais-tu ?",
        bonne: "B",
        options: [
          { lettre: "A", texte: "Clé ordinaire, serrer à fond." },
          { lettre: "B", texte: "Régler la clé dynamométrique au couple de la gamme, serrer jusqu’au déclic, s’arrêter." },
          { lettre: "C", texte: "Continuer un quart de tour après le déclic « pour être sûr »." },
        ],
      },
      {
        enonce: "Bouchons hors tolérance (BOU-M1). Premier geste ?",
        bonne: "A",
        options: [
          { lettre: "A", texte: "Mesurer le couple et le comparer à la tolérance de la gamme." },
          { lettre: "B", texte: "Resserrer toutes les têtes à la main." },
          { lettre: "C", texte: "Remplacer P-BOU-01 sans mesurer." },
        ],
      },
    ],
  },
  {
    id: "O-ETAL",
    titre: "O-ETAL",
    facultative: false,
    questions: [
      {
        enonce: "Sonde de niveau remplacée (REM-M2). Comment valider le réglage ?",
        bonne: "B",
        options: [
          { lettre: "A", texte: "Se fier à l’affichage automate s’il n’est plus en défaut." },
          { lettre: "B", texte: "Comparer le niveau réel (bouteille ou étalon) à la mesure, ajuster, contrôler des bouteilles." },
          { lettre: "C", texte: "Relancer et attendre le contrôle en bout de ligne." },
        ],
      },
      {
        enonce: "Pourquoi l’étalon, et pas seulement l’affichage ?",
        bonne: "A",
        options: [
          { lettre: "A", texte: "Sans référence de niveau connu, une sonde dérivée peut quand même afficher une valeur cohérente." },
          { lettre: "B", texte: "L’étalon sert à remplir plus vite." },
          { lettre: "C", texte: "L’automate est toujours plus précis qu’une mesure physique." },
        ],
      },
    ],
  },
  {
    id: "O-VAT",
    titre: "O-VAT (FAR-M1, CON-M1 ; BR ; gants isolants et écran facial)",
    facultative: false,
    questions: [
      {
        enonce: "Ordre du geste ?",
        bonne: "B",
        options: [
          { lettre: "A", texte: "Mesurer au multimètre, consigner seulement s’il y a de la tension." },
          { lettre: "B", texte: "Consigner, EPI, auto-test du VAT, mesure au plus près de la zone de travail, auto-test du VAT à nouveau." },
          { lettre: "C", texte: "Machine à l’arrêt : intervenir, il n’y a plus de tension." },
        ],
      },
      {
        enonce: "Le multimètre peut-il remplacer le VAT ?",
        bonne: "B",
        options: [
          { lettre: "A", texte: "Oui, en voltmètre." },
          { lettre: "B", texte: "Non. L’absence de tension se vérifie au VAT (NF C18-510), avec auto-test avant et après." },
          { lettre: "C", texte: "Oui, si la machine est à l’arrêt." },
        ],
      },
    ],
  },
  {
    id: "O-CONS",
    titre: "O-CONS (CON-M1)",
    facultative: false,
    questions: [
      {
        enonce: "Défaut CON-M1. Premier geste ?",
        bonne: "B",
        options: [
          { lettre: "A", texte: "Remplacer le variateur P-CON-01." },
          { lettre: "B", texte: "Lire le défaut sur la console (variateur ou carte E/S) avant d’agir." },
          { lettre: "C", texte: "Reset sans lire le code." },
        ],
      },
      {
        enonce: "Pièce consommée sur CON-M1 ?",
        bonne: "B",
        options: [
          { lettre: "A", texte: "Toujours P-CON-01." },
          { lettre: "B", texte: "1 panne sur 4 : P-CON-02 ; les 3 autres : réglage sans pièce ; jamais le variateur." },
          { lettre: "C", texte: "Toujours P-CON-02." },
        ],
      },
    ],
  },
  {
    id: "O-PALAN",
    titre: "O-PALAN (REM-M3, avec O-DYN)",
    facultative: false,
    questions: [
      {
        enonce: "Motoréducteur, ordre de grandeur 80 à 150 kg. Comment le manutentionner ?",
        bonne: "B",
        options: [
          { lettre: "A", texte: "À deux, à la main." },
          { lettre: "B", texte: "Palan et potence, CMU 250 kg vérifiée par rapport à la charge, élingage prévu, personne sous la charge." },
          { lettre: "C", texte: "Transpalette sous le carrousel, sans palan." },
        ],
      },
      {
        enonce: "Après la pose, que faut-il encore ?",
        bonne: "B",
        options: [
          { lettre: "A", texte: "Rien, le palan suffit." },
          { lettre: "B", texte: "Serrer les fixations au couple avec O-DYN, aussi obligatoire sur REM-M3." },
          { lettre: "C", texte: "Acheter l’analyseur vibratoire avant d’intervenir." },
        ],
      },
    ],
  },
  {
    id: "O-MULTI",
    titre: "O-MULTI (facultative, SOU-M1)",
    facultative: true,
    questions: [
      {
        enonce: "Contrôle de la lampe infrarouge. Geste juste ?",
        bonne: "A",
        options: [
          { lettre: "A", texte: "Mesure ohmique de la lampe, hors tension." },
          { lettre: "B", texte: "Mesure de tension en service, comme un VAT." },
          { lettre: "C", texte: "Remplacer la lampe sans mesurer." },
        ],
      },
      {
        enonce: "Ce multimètre tient-il lieu de VAT sur FAR-M1 ou CON-M1 ?",
        bonne: "B",
        options: [
          { lettre: "A", texte: "Oui." },
          { lettre: "B", texte: "Non. Ici il sert à une mesure hors tension ; l’absence de tension se vérifie au VAT." },
          { lettre: "C", texte: "Oui, si on n’a pas les gants isolants." },
        ],
      },
    ],
  },
];

/** Ordre dans la paire, proposition retenue : palan puis clé, VAT puis console. */
export const ORDRE_QUETE_MODE: Readonly<Record<string, readonly string[]>> = {
  "REM-M3": ["O-PALAN", "O-DYN"],
  "CON-M1": ["O-VAT", "O-CONS"],
};

export function queteParId(id: string): QueteOutil {
  const quete = QUETES.find((item) => item.id === id);
  if (!quete) throw new Error(`Quête inconnue : ${id}`);
  return quete;
}

export function queteReussie(id: string, reponses: readonly string[] | null): boolean {
  if (!reponses || reponses.length !== 2) return false;
  const quete = queteParId(id);
  return reponses[0] === quete.questions[0].bonne && reponses[1] === quete.questions[1].bonne;
}
