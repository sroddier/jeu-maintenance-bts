/**
 * Réception des scores du jeu « Chef du service maintenance ».
 *
 * À coller tel quel dans le tableur : Extensions > Apps Script.
 * Déployer en application web (Exécuter en tant que : Moi ; Qui a accès : Tout le monde).
 * Le mode d'emploi est dans docs/google-sheets.md.
 * Laisser le moteur d'exécution par défaut (V8).
 *
 * doPost lit un JSON envoyé en text/plain et ajoute une ligne dans l'onglet Scores.
 * doGet ne renvoie aucun score : le tableur reste privé dans le Drive du professeur.
 * L'onglet Meilleur score est recalculé à chaque envoi.
 *
 * Règle de note, la même que src/online/meilleur.ts :
 * une ligne par élève (prénom + initiale) et par niveau,
 * le score le plus haut parmi les tentatives 1 et 2.
 * À score égal, la tentative la plus ancienne est gardée.
 * La tentative 3 et les suivantes restent dans Scores et ne changent pas la note.
 * Le numéro de tentative est attribué ici, à l'arrivée, pour ce prénom et ce niveau.
 *
 * Le jeu n'envoie pas de groupe ni de classe : ces colonnes n'existent pas.
 * Champs reçus : id, pseudo, seed, niveau, score, ao,
 * etoiles, pct_calculs_justes, version_jeu,
 * et, s'ils sont là, badges_obtenus et nb_badges.
 * Un ancien envoi sans ces deux champs reste accepté.
 * Un onglet qui a encore les anciens titres reçoit les deux colonnes à la fin.
 * Les lignes déjà écrites ne sont pas effacées.
 * Colonnes N3, en fin de ligne : oublis_consignation, rupture_critique, o_vib_achete.
 * Un envoi de niveau 1 ou 2, ou un ancien envoi, laisse ces trois cellules vides.
 */

var ENTETES_SCORES = [
  "Date",
  "Prénom",
  "Niveau",
  "Version du jeu",
  "Tentative",
  "Score",
  "Étoiles",
  "Ao",
  "Graine",
  "% calculs justes",
  "Identifiant",
  "Badges obtenus",
  "Nombre de badges",
  "Points Ao",
  "Points coût",
  "Points TRS",
  "Points calculs",
  "Points bons de commande",
  "Points dépassement",
  "Points justesse",
  "Note /20",
  "TRS %",
  "Coût global (€)",
  "Coût de référence (€)",
  "Oublis consignation",
  "Rupture critique",
  "O-VIB acheté",
];

var ENTETES_SCORES_ANCIENS = ENTETES_SCORES.slice(0, 11);
var ENTETES_SCORES_BADGES = ENTETES_SCORES.slice(0, 13);
var ENTETES_SCORES_DETAIL = ENTETES_SCORES.slice(0, 24);

var ENTETES_MEILLEUR = [
  "Prénom",
  "Niveau",
  "Score",
  "Tentative retenue",
  "Étoiles",
  "Ao",
  "Date",
  "Graine",
  "% calculs justes",
  "Version du jeu",
  "Identifiant",
  "Tentatives reçues",
  "Badges obtenus",
  "Nombre de badges",
  "Points Ao",
  "Points coût",
  "Points TRS",
  "Points calculs",
  "Points bons de commande",
  "Points dépassement",
  "Points justesse",
  "Note /20",
  "TRS %",
  "Coût global (€)",
  "Coût de référence (€)",
  "Oublis consignation",
  "Rupture critique",
  "O-VIB acheté",
];

var ENTETES_MEILLEUR_ANCIENS = ENTETES_MEILLEUR.slice(0, 12);
var ENTETES_MEILLEUR_BADGES = ENTETES_MEILLEUR.slice(0, 14);
var ENTETES_MEILLEUR_DETAIL = ENTETES_MEILLEUR.slice(0, 25);

var LETTRES = "A-Za-zàâäéèêëïîôùûüÿçœæÀÂÄÉÈÊËÏÎÔÙÛÜŸÇŒÆáíóúñÁÍÓÚÑ";
var PSEUDO_OK = new RegExp("^[0-9" + LETTRES + " _.\\-]+$");
var PSEUDO_LETTRE = new RegExp("[" + LETTRES + "]");
var UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
var VERSION_OK = /^[0-9A-Za-z.+_-]{1,32}$/;
var TAILLE_MAX_CORPS = 8000;

function doPost(e) {
  var verrou = LockService.getScriptLock();
  if (!verrou.tryLock(20000)) return reponse(false, "occupe");
  try {
    var ligne = lireCorps(e);
    if (!ligne) return reponse(false, "invalide");
    var scores = assurerScores();
    if (!idPresent(scores, ligne.id)) {
      var tentative = compterTentatives(scores, ligne.pseudo, ligne.niveau) + 1;
      scores.appendRow([
        new Date(),
        ligne.pseudo,
        ligne.niveau,
        ligne.version,
        tentative,
        ligne.score,
        ligne.etoiles,
        ligne.ao,
        ligne.seed,
        ligne.pct,
        ligne.id,
        ligne.badges,
        ligne.nb,
        ligne.pointsAo,
        ligne.pointsCout,
        ligne.pointsTrs,
        ligne.pointsCalculs,
        ligne.pointsBons,
        ligne.pointsDepassement,
        ligne.pointsJustesse,
        ligne.note20,
        ligne.trsPct,
        ligne.coutGlobal,
        ligne.coutReference,
        ligne.oublisConsignation,
        ligne.ruptureCritique,
        ligne.oVibAchete,
      ]);
    }
    ecrireMeilleurScore(scores);
    SpreadsheetApp.flush();
    return reponse(true);
  } catch (erreur) {
    return reponse(false, "invalide");
  } finally {
    verrou.releaseLock();
  }
}

/** Aucun score dans cette réponse. Ouvrir l'adresse dans un navigateur ne montre que cette phrase. */
function doGet() {
  return ContentService
    .createTextOutput("Cette adresse reçoit les scores du jeu. Elle ne les affiche pas.")
    .setMimeType(ContentService.MimeType.TEXT);
}

/** À lancer à la main (Exécuter) si des lignes de Scores ont été effacées à la main. */
function recalculerMeilleurScore() {
  var verrou = LockService.getScriptLock();
  if (!verrou.tryLock(20000)) {
    throw new Error("Le tableur est occupé. Réessaie dans un instant.");
  }
  try {
    ecrireMeilleurScore(assurerScores());
    SpreadsheetApp.flush();
  } finally {
    verrou.releaseLock();
  }
}

function reponse(ok, erreur) {
  var corps = ok ? { ok: true } : { ok: false, erreur: erreur || "invalide" };
  return ContentService.createTextOutput(JSON.stringify(corps)).setMimeType(ContentService.MimeType.JSON);
}

function lireCorps(e) {
  if (!e || !e.postData || typeof e.postData.contents !== "string") return null;
  var brut = e.postData.contents;
  if (brut.length === 0 || brut.length > TAILLE_MAX_CORPS) return null;
  var data;
  try {
    data = JSON.parse(brut);
  } catch (erreur) {
    return null;
  }
  return validerLigne(data);
}

function validerLigne(data) {
  if (!data || typeof data !== "object" || Object.prototype.toString.call(data) !== "[object Object]") return null;
  if (!uuidValide(data.id)) return null;
  if (!pseudoValide(data.pseudo)) return null;
  if (!seedValide(data.seed)) return null;
  if (!entierDans(data.niveau, 1, 6)) return null;
  if (!nombreDansBornes(data.score)) return null;
  if (!nombreDansBornes(data.ao)) return null;
  if (!entierDans(data.etoiles, 0, 3)) return null;
  if (!nombreDansBornes(data.pct_calculs_justes)) return null;
  if (typeof data.version_jeu !== "string" || !VERSION_OK.test(data.version_jeu)) return null;
  var badges = validerBadges(data);
  if (!badges) return null;
  var detail = validerDetail(data);
  if (!detail) return null;
  var n3 = validerN3(data);
  if (!n3) return null;
  return {
    id: data.id,
    pseudo: data.pseudo,
    seed: data.seed,
    niveau: data.niveau,
    score: data.score,
    ao: data.ao,
    etoiles: data.etoiles,
    pct: data.pct_calculs_justes,
    version: data.version_jeu,
    badges: badges.badges,
    nb: badges.nb,
    pointsAo: detail.pointsAo,
    pointsCout: detail.pointsCout,
    pointsTrs: detail.pointsTrs,
    pointsCalculs: detail.pointsCalculs,
    pointsBons: detail.pointsBons,
    pointsDepassement: detail.pointsDepassement,
    pointsJustesse: detail.pointsJustesse,
    note20: detail.note20,
    trsPct: detail.trsPct,
    coutGlobal: detail.coutGlobal,
    coutReference: detail.coutReference,
    oublisConsignation: n3.oublisConsignation,
    ruptureCritique: n3.ruptureCritique,
    oVibAchete: n3.oVibAchete,
  };
}

/** Absents : ancien envoi ou niveau 1/2, cellules vides. Présents : entier ≥ 0 et « oui » / « non ». */
function validerN3(data) {
  var oublis = celluleOublis(data, "oublis_consignation");
  var rupture = celluleOuiNon(data, "rupture_critique");
  var ovib = celluleOuiNon(data, "o_vib_achete");
  if (oublis === null || rupture === null || ovib === null) return null;
  return { oublisConsignation: oublis, ruptureCritique: rupture, oVibAchete: ovib };
}

function celluleOublis(data, cle) {
  if (!Object.prototype.hasOwnProperty.call(data, cle) || data[cle] === null || data[cle] === "") return "";
  var n = data[cle];
  if (typeof n !== "number" || !isFinite(n) || Math.floor(n) !== n || n < 0 || n > 999) return null;
  return n;
}

function celluleOuiNon(data, cle) {
  if (!Object.prototype.hasOwnProperty.call(data, cle) || data[cle] === null || data[cle] === "") return "";
  if (data[cle] === "oui" || data[cle] === "non") return data[cle];
  return null;
}

/** Champ absent ou null : cellule vide. Un nombre hors barème refuse la ligne. */
function validerDetail(data) {
  var bornes = [
    ["points_ao", 100],
    ["points_cout", 100],
    ["points_trs", 100],
    ["points_calculs", 100],
    ["points_bons", 100],
    ["points_depassement", 100],
    ["points_justesse", 100],
    ["note_sur_20", 20],
    ["trs_pct", 100],
    ["cout_global", 1e12],
    ["cout_reference", 1e12],
  ];
  var sortie = {};
  var noms = ["pointsAo", "pointsCout", "pointsTrs", "pointsCalculs", "pointsBons", "pointsDepassement", "pointsJustesse", "note20", "trsPct", "coutGlobal", "coutReference"];
  for (var i = 0; i < bornes.length; i++) {
    var cle = bornes[i][0];
    if (!Object.prototype.hasOwnProperty.call(data, cle) || data[cle] === null) {
      sortie[noms[i]] = "";
      continue;
    }
    var n = data[cle];
    if (typeof n !== "number" || !isFinite(n) || n < -1e-6 || n > bornes[i][1] + 1e-6) return null;
    sortie[noms[i]] = n < 0 ? 0 : n;
  }
  return sortie;
}

/** Absents tous les deux : ancien envoi, cellules vides. Présents : codes « F1, F2 » et un entier 0 à 8. */
function validerBadges(data) {
  var aListe = Object.prototype.hasOwnProperty.call(data, "badges_obtenus");
  var aNombre = Object.prototype.hasOwnProperty.call(data, "nb_badges");
  if (!aListe && !aNombre) return { badges: "", nb: "" };
  if (!aListe || !aNombre) return null;
  if (typeof data.badges_obtenus !== "string" || data.badges_obtenus.length > 80) return null;
  if (!entierDans(data.nb_badges, 0, 8)) return null;
  if (data.badges_obtenus === "") return data.nb_badges === 0 ? { badges: "", nb: 0 } : null;
  if (!/^(F([1-9]|1[01])|Consignateur|Pilote)(, (F([1-9]|1[01])|Consignateur|Pilote))*$/.test(data.badges_obtenus)) return null;
  var morceaux = data.badges_obtenus.split(", ");
  var vus = {};
  for (var i = 0; i < morceaux.length; i++) {
    if (vus[morceaux[i]]) return null;
    vus[morceaux[i]] = true;
  }
  if (morceaux.length !== data.nb_badges) return null;
  return { badges: data.badges_obtenus, nb: data.nb_badges };
}

function uuidValide(id) {
  return typeof id === "string" && UUID.test(id);
}

function pseudoValide(pseudo) {
  return (
    typeof pseudo === "string" &&
    pseudo.length >= 3 &&
    pseudo.length <= 20 &&
    pseudo === pseudo.trim() &&
    PSEUDO_OK.test(pseudo) &&
    PSEUDO_LETTRE.test(pseudo)
  );
}

function seedValide(seed) {
  if (typeof seed !== "string") return false;
  if (seed.length < 1 || seed.length > 80) return false;
  if (seed !== seed.trim()) return false;
  for (var i = 0; i < seed.length; i++) {
    var code = seed.charCodeAt(i);
    if (code <= 31 || code === 127) return false;
  }
  return true;
}

function nombreDansBornes(n) {
  return typeof n === "number" && isFinite(n) && n >= 0 && n <= 100;
}

function entierDans(n, min, max) {
  return typeof n === "number" && isFinite(n) && Math.floor(n) === n && n >= min && n <= max;
}

function preparerClasseur() {
  var classeur = SpreadsheetApp.getActiveSpreadsheet();
  classeur.setSpreadsheetTimeZone("Europe/Paris");
  return classeur;
}

function assurerScores() {
  var feuille = assurerOnglet("Scores", ENTETES_SCORES, [ENTETES_SCORES_ANCIENS, ENTETES_SCORES_BADGES, ENTETES_SCORES_DETAIL], true);
  feuille.getRange("A:A").setNumberFormat("dd/MM/yyyy HH:mm:ss");
  return feuille;
}

function assurerMeilleur() {
  var feuille = assurerOnglet("Meilleur score", ENTETES_MEILLEUR, [ENTETES_MEILLEUR_ANCIENS, ENTETES_MEILLEUR_BADGES, ENTETES_MEILLEUR_DETAIL], false);
  feuille.getRange("G:G").setNumberFormat("dd/MM/yyyy HH:mm:ss");
  return feuille;
}

function assurerOnglet(nom, enTetes, historiques, peutRenommerLaFeuilleVide) {
  var classeur = preparerClasseur();
  var feuille = classeur.getSheetByName(nom);
  if (!feuille) {
    var feuilles = classeur.getSheets();
    if (peutRenommerLaFeuilleVide && feuilles.length === 1 && feuilles[0].getLastRow() === 0) {
      feuilles[0].setName(nom);
      feuille = feuilles[0];
    } else {
      feuille = classeur.insertSheet(nom, classeur.getNumSheets());
    }
  }
  var largeur = Math.max(feuille.getLastColumn(), enTetes.length, 1);
  var premiere = feuille.getRange(1, 1, 1, largeur).getValues()[0];
  var decision = comparerEnTetes(premiere, enTetes, historiques);
  if (decision.action === "ecrire") {
    feuille.getRange(1, 1, 1, enTetes.length).setValues([enTetes]);
    feuille.setFrozenRows(1);
    feuille.getRange(1, 1, 1, enTetes.length).setFontWeight("bold");
    return feuille;
  }
  if (decision.action === "ajouter") {
    feuille.getRange(1, decision.depuis + 1, 1, decision.colonnes.length).setValues([decision.colonnes]);
    feuille.getRange(1, decision.depuis + 1, 1, decision.colonnes.length).setFontWeight("bold");
    return feuille;
  }
  if (decision.action === "ok") return feuille;
  throw new Error("en-tetes");
}

/** Première ligne vide, déjà à jour, anciens titres à compléter, ou refus. Ne touche pas aux lignes de données. */
function comparerEnTetes(presents, attendus, historiques) {
  var lus = [];
  var i;
  for (i = 0; i < presents.length; i++) lus.push(presents[i] == null ? "" : String(presents[i]));
  while (lus.length > 0 && lus[lus.length - 1] === "") lus.pop();
  if (lus.length === 0) return { action: "ecrire" };
  if (listesEgales(lus, attendus)) return { action: "ok" };
  for (i = 0; i < historiques.length; i++) {
    var ancien = historiques[i];
    if (listesEgales(lus, ancien) && estPrefixe(ancien, attendus)) {
      return { action: "ajouter", depuis: ancien.length, colonnes: attendus.slice(ancien.length) };
    }
  }
  return { action: "refuser" };
}

function estPrefixe(court, long) {
  if (court.length >= long.length) return false;
  for (var i = 0; i < court.length; i++) if (court[i] !== long[i]) return false;
  return true;
}

function listesEgales(a, b) {
  if (a.length !== b.length) return false;
  for (var i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
  return true;
}

function idPresent(feuille, id) {
  var valeurs = lireValeurs(feuille);
  for (var i = 0; i < valeurs.length; i++) {
    if (String(valeurs[i][10]) === id) return true;
  }
  return false;
}

function compterTentatives(feuille, pseudo, niveau) {
  var valeurs = lireValeurs(feuille);
  var n = 0;
  for (var i = 0; i < valeurs.length; i++) {
    if (valeurs[i][1] === pseudo && Number(valeurs[i][2]) === niveau) n++;
  }
  return n;
}

function lireValeurs(feuille) {
  var dernier = feuille.getLastRow();
  if (dernier < 2) return [];
  return feuille.getRange(2, 1, dernier - 1, ENTETES_SCORES.length).getValues();
}

function ecrireMeilleurScore(scores) {
  var meilleur = assurerMeilleur();
  var notes = calculerNotes(lireLignesScores(scores));
  var dernier = meilleur.getLastRow();
  if (dernier >= 2) {
    meilleur.getRange(2, 1, dernier - 1, ENTETES_MEILLEUR.length).clearContent();
  }
  if (notes.length === 0) return;
  var table = [];
  for (var i = 0; i < notes.length; i++) {
    var note = notes[i];
    table.push([
      note.pseudo,
      note.niveau,
      note.score,
      note.tentative,
      note.etoiles,
      note.ao,
      note.date,
      note.seed,
      note.pct,
      note.version,
      note.id,
      note.recues,
      note.badges,
      note.nb,
      note.pointsAo,
      note.pointsCout,
      note.pointsTrs,
      note.pointsCalculs,
      note.pointsBons,
      note.pointsDepassement,
      note.pointsJustesse,
      note.note20,
      note.trsPct,
      note.coutGlobal,
      note.coutReference,
      note.oublisConsignation,
      note.ruptureCritique,
      note.oVibAchete,
    ]);
  }
  meilleur.getRange(2, 1, notes.length, ENTETES_MEILLEUR.length).setValues(table);
}

function lireLignesScores(feuille) {
  var valeurs = lireValeurs(feuille);
  var lignes = [];
  for (var i = 0; i < valeurs.length; i++) {
    var row = valeurs[i];
    var pseudo = String(row[1] || "");
    if (!pseudo) continue;
    lignes.push({
      date: row[0],
      pseudo: pseudo,
      niveau: Number(row[2]),
      version: String(row[3] || ""),
      tentative: Number(row[4]),
      score: Number(row[5]),
      etoiles: Number(row[6]),
      ao: Number(row[7]),
      seed: String(row[8] || ""),
      pct: Number(row[9]),
      id: String(row[10] || ""),
      badges: row.length > 11 && row[11] !== "" && row[11] != null ? String(row[11]) : "",
      nb: row.length > 12 && row[12] !== "" && row[12] != null ? Number(row[12]) : "",
      pointsAo: celluleDetail(row, 13),
      pointsCout: celluleDetail(row, 14),
      pointsTrs: celluleDetail(row, 15),
      pointsCalculs: celluleDetail(row, 16),
      pointsBons: celluleDetail(row, 17),
      pointsDepassement: celluleDetail(row, 18),
      pointsJustesse: celluleDetail(row, 19),
      note20: celluleDetail(row, 20),
      trsPct: celluleDetail(row, 21),
      coutGlobal: celluleDetail(row, 22),
      coutReference: celluleDetail(row, 23),
      oublisConsignation: celluleDetail(row, 24),
      ruptureCritique: celluleDetail(row, 25),
      oVibAchete: celluleDetail(row, 26),
    });
  }
  return lignes;
}

function celluleDetail(row, index) {
  if (row.length <= index || row[index] === "" || row[index] == null) return "";
  return row[index];
}

function calculerNotes(lignes) {
  var groupes = {};
  var ordre = [];
  for (var i = 0; i < lignes.length; i++) {
    var ligne = lignes[i];
    var cle = String(ligne.niveau) + "\n" + ligne.pseudo;
    if (!groupes[cle]) {
      groupes[cle] = [];
      ordre.push(cle);
    }
    groupes[cle].push(ligne);
  }
  var notes = [];
  for (var g = 0; g < ordre.length; g++) {
    var liste = groupes[ordre[g]];
    var premieres = [];
    for (var j = 0; j < liste.length; j++) {
      if (liste[j].tentative === 1 || liste[j].tentative === 2) premieres.push(liste[j]);
    }
    if (premieres.length === 0) continue;
    premieres.sort(function (a, b) {
      return a.tentative - b.tentative;
    });
    var meilleure = premieres[0];
    for (var k = 1; k < premieres.length; k++) {
      if (premieres[k].score > meilleure.score) meilleure = premieres[k];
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
      pct: meilleure.pct,
      version: meilleure.version,
      id: meilleure.id,
      recues: liste.length,
      badges: meilleure.badges,
      nb: meilleure.nb,
      pointsAo: meilleure.pointsAo,
      pointsCout: meilleure.pointsCout,
      pointsTrs: meilleure.pointsTrs,
      pointsCalculs: meilleure.pointsCalculs,
      pointsBons: meilleure.pointsBons,
      pointsDepassement: meilleure.pointsDepassement,
      pointsJustesse: meilleure.pointsJustesse,
      note20: meilleure.note20,
      trsPct: meilleure.trsPct,
      coutGlobal: meilleure.coutGlobal,
      coutReference: meilleure.coutReference,
      oublisConsignation: meilleure.oublisConsignation,
      ruptureCritique: meilleure.ruptureCritique,
      oVibAchete: meilleure.oVibAchete,
    });
  }
  notes.sort(function (a, b) {
    if (a.pseudo < b.pseudo) return -1;
    if (a.pseudo > b.pseudo) return 1;
    return a.niveau - b.niveau;
  });
  return notes;
}
