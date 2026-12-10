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
];

var ENTETES_SCORES_ANCIENS = ENTETES_SCORES.slice(0, ENTETES_SCORES.length - 2);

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
];

var ENTETES_MEILLEUR_ANCIENS = ENTETES_MEILLEUR.slice(0, ENTETES_MEILLEUR.length - 2);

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
  };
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
  if (!/^F[1-8](, F[1-8])*$/.test(data.badges_obtenus)) return null;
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
  var feuille = assurerOnglet("Scores", ENTETES_SCORES, ENTETES_SCORES_ANCIENS, true);
  feuille.getRange("A:A").setNumberFormat("dd/MM/yyyy HH:mm:ss");
  return feuille;
}

function assurerMeilleur() {
  var feuille = assurerOnglet("Meilleur score", ENTETES_MEILLEUR, ENTETES_MEILLEUR_ANCIENS, false);
  feuille.getRange("G:G").setNumberFormat("dd/MM/yyyy HH:mm:ss");
  return feuille;
}

function assurerOnglet(nom, enTetes, anciens, peutRenommerLaFeuilleVide) {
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
  var decision = comparerEnTetes(premiere, enTetes, anciens);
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
function comparerEnTetes(presents, attendus, anciens) {
  var lus = [];
  var i;
  for (i = 0; i < presents.length; i++) lus.push(presents[i] == null ? "" : String(presents[i]));
  while (lus.length > 0 && lus[lus.length - 1] === "") lus.pop();
  if (lus.length === 0) return { action: "ecrire" };
  if (listesEgales(lus, attendus)) return { action: "ok" };
  if (listesEgales(lus, anciens)) {
    return { action: "ajouter", depuis: anciens.length, colonnes: attendus.slice(anciens.length) };
  }
  return { action: "refuser" };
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
    });
  }
  return lignes;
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
    });
  }
  notes.sort(function (a, b) {
    if (a.pseudo < b.pseudo) return -1;
    if (a.pseudo > b.pseudo) return 1;
    return a.niveau - b.niveau;
  });
  return notes;
}
