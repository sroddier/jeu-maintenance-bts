/**
 * Note retenue pour un élève et un niveau.
 * Même règle que apps-script/Code.gs : parmi les tentatives 1 et 2,
 * le score le plus haut. À score égal, la tentative la plus ancienne.
 * La tentative 3 et les suivantes ne changent pas la note.
 * Le numéro de tentative est celui que le tableur attribue à l'arrivée.
 */
export interface LigneScore {
  pseudo: string;
  niveau: number;
  tentative: number;
  score: number;
  etoiles: number;
  ao: number;
  date: string;
  seed: string;
  pctCalculsJustes: number;
  versionJeu: string;
  id: string;
}

export interface NoteRetenue {
  pseudo: string;
  niveau: number;
  tentative: number;
  score: number;
  etoiles: number;
  ao: number;
  date: string;
  seed: string;
  pctCalculsJustes: number;
  versionJeu: string;
  id: string;
  tentativesRecues: number;
}

export function meilleuresNotes(lignes: readonly LigneScore[]): NoteRetenue[] {
  const groupes = new Map<string, LigneScore[]>();
  for (const ligne of lignes) {
    const cle = `${ligne.niveau}\n${ligne.pseudo}`;
    const liste = groupes.get(cle);
    if (liste) liste.push(ligne);
    else groupes.set(cle, [ligne]);
  }

  const notes: NoteRetenue[] = [];
  for (const liste of groupes.values()) {
    const premieres = liste
      .filter((ligne) => ligne.tentative === 1 || ligne.tentative === 2)
      .sort((a, b) => a.tentative - b.tentative);
    if (premieres.length === 0) continue;
    let meilleure = premieres[0];
    for (const candidat of premieres.slice(1)) {
      if (candidat.score > meilleure.score) meilleure = candidat;
    }
    notes.push({
      pseudo: meilleure.pseudo,
      niveau: meilleure.niveau,
      tentative: meilleure.tentative,
      score: meilleure.score,
      etoiles: meilleure.etoiles,
      ao: meilleure.ao,
      date: meilleure.date,
      seed: meilleure.seed,
      pctCalculsJustes: meilleure.pctCalculsJustes,
      versionJeu: meilleure.versionJeu,
      id: meilleure.id,
      tentativesRecues: liste.length,
    });
  }

  notes.sort((a, b) => {
    if (a.pseudo < b.pseudo) return -1;
    if (a.pseudo > b.pseudo) return 1;
    return a.niveau - b.niveau;
  });
  return notes;
}
