# Recevoir les scores dans un Google Sheet

Le jeu envoie le score à la fin de la partie. Il arrive dans un tableur de ton Drive. Toi seul peux l'ouvrir. Les élèves ne voient pas les scores des autres.

Le fichier à modifier ensuite est `src/online/config.ts`.

- **Ligne 11**, `URL_ENVOI_SCORES` : l'adresse qui se termine par `/exec`.
- **Ligne 14**, `URL_TABLEUR_SCORES` : l'adresse du tableur.

Le détail est à l'étape « Coller les deux adresses ». Tu peux aussi me les envoyer, je les collerai.

Compte à utiliser pour tout ce qui suit : **sroddier@gmail.com**. Pas l'adresse de l'académie.

## 1. Ouvrir Google avec le bon compte

1. Ouvre **Chrome** sur Windows.
2. Va sur [https://sheets.google.com](https://sheets.google.com).
3. Regarde la photo ronde en haut à droite. Clique dessus.
4. Si tu ne vois pas **sroddier@gmail.com**, clique sur **Ajouter un autre compte** et connecte-toi avec cette adresse.
5. Une fois ce compte affiché, reclique sur la photo et vérifie que c'est bien lui qui est actif.

## 2. Créer le tableur

1. Sur [https://sheets.google.com](https://sheets.google.com), clique sur **Vierge** (une feuille vide).
2. En haut à gauche, le titre dit « Feuille de calcul sans titre ». Clique dessus.
3. Écris `Scores jeu maintenance` et appuie sur Entrée.
4. Ne clique pas sur **Partager**. Le tableur doit rester privé. Seul sroddier@gmail.com l'ouvre.

Les onglets **Scores** et **Meilleur score** n'existent pas encore. Ils apparaissent au premier score reçu. C'est normal.

## 3. Coller le script

1. Dans le tableur, menu **Extensions**, puis **Apps Script**.
2. Un nouvel onglet s'ouvre. Il contient quelques lignes d'exemple (`function myFunction`).
3. Clique dans cette zone de texte. **Ctrl+A** pour tout sélectionner, puis **Suppr**.
4. Sur GitHub, ouvre ce dépôt, le dossier `apps-script`, le fichier `Code.gs`.
5. Clique dans le fichier. **Ctrl+A**, puis **Ctrl+C**.
6. Reviens dans l'onglet Apps Script. **Ctrl+V**.
7. Vérifie que les accents sont restés : tu dois lire `Prénom` et `Étoiles`, pas des signes bizarres. Si ce n'est pas le cas, reviens au fichier et recopie.
8. **Ctrl+S** pour enregistrer. Si Google demande un nom de projet, écris `Scores du jeu`.
9. Ne change pas le moteur d'exécution. Il doit rester **V8**, le réglage par défaut.

Ne renomme pas les colonnes plus tard. Le script refuse une ligne si les titres ne sont plus les siens.

## 4. Déployer l'application web

1. En haut à droite, clique sur **Déployer**.
2. Clique sur **Nouveau déploiement**.
3. À côté de « Sélectionner le type », clique sur l'engrenage.
4. Choisis **Application Web**.
5. Description : `Réception des scores`.
6. **Exécuter en tant que** : **Moi**. L'adresse affichée doit être sroddier@gmail.com.
7. **Qui a accès** : **Tout le monde**.
8. Clique sur **Déployer**.

« Tout le monde » veut dire : le jeu, qui n'est pas connecté à Google, a le droit d'ajouter une ligne. Cela ne donne pas le tableur aux élèves. Le tableur reste privé. Ne clique toujours pas sur **Partager**.

## 5. Passer l'écran « Google n'a pas validé cette application »

La première fois, Google demande une autorisation.

1. Clique sur **Autoriser l'accès**.
2. Choisis **sroddier@gmail.com**.
3. Un écran dit **Google n'a pas validé cette application**. C'est attendu : le script est le tien, Google ne l'a pas examiné.
4. Clique sur **Paramètres avancés** (en bas, en petit).
5. Clique sur **Accéder à Scores du jeu (non sécurisé)**. Le nom est celui du projet. S'il est un peu différent, prends le lien qui parle de ton projet.
6. Clique sur **Autoriser** (ou **Continuer**).

Google dit que le script peut voir et modifier les feuilles de calcul. C'est lui qui écrit les scores dans ce tableur. Tu peux accepter.

Si l'écran est en anglais : **Google hasn't verified this app**, puis **Advanced**, puis **Go to Scores du jeu (unsafe)**, puis **Allow**.

## 6. Copier les deux adresses

1. Après l'autorisation, une fenêtre montre **URL de l'application Web**. Elle se termine par `/exec`. Clique sur **Copier**, ou sélectionne-la (**Ctrl+A**) et copie-la (**Ctrl+C**). Garde-la : c'est l'adresse d'envoi.
2. Ne prends pas une adresse qui se termine par `/dev`.
3. Reviens dans l'onglet du **tableur** (pas l'onglet du script). Clique dans la barre d'adresse en haut de Chrome. **Ctrl+A**, puis **Ctrl+C**. Cette adresse commence par `https://docs.google.com/spreadsheets/d/`. C'est l'adresse du tableur.

Colle-les un instant dans le Bloc-notes pour ne pas les mélanger.

## 7. Coller les adresses dans le jeu

Fichier : `src/online/config.ts`

Deux lignes à modifier, et rien d'autre :

- **Ligne 11.** Entre les guillemets de `URL_ENVOI_SCORES`, colle l'adresse qui se termine par `/exec`.
- **Ligne 14.** Entre les guillemets de `URL_TABLEUR_SCORES`, colle l'adresse du tableur.

Avant :

```text
export const URL_ENVOI_SCORES = "";
export const URL_TABLEUR_SCORES = "";
```

Après (les adresses seront les tiennes) :

```text
export const URL_ENVOI_SCORES = "https://script.google.com/macros/s/xxxxxxxx/exec";
export const URL_TABLEUR_SCORES = "https://docs.google.com/spreadsheets/d/xxxxxxxx/edit";
```

Laisse les guillemets. N'ajoute pas d'espace avant l'adresse.

Si tu préfères ne pas toucher au fichier, envoie-moi les deux adresses en disant laquelle finit par `/exec`. Je les collerai.

Tant que ces lignes sont vides, le jeu ne plante pas. À la fin de la partie, un texte calme dit que le score reste sur l'ordinateur. Le bouton **Exporter le CSV** reste là. La page **Espace prof** explique que l'adresse du tableur n'est pas renseignée.

Quand le fichier est enregistré et que le site est republié, les parties suivantes arrivent dans le tableur.

## 8. Tester

1. Colle l'adresse `/exec` dans la barre d'adresse et appuie sur Entrée. Tu dois lire : « Cette adresse reçoit les scores du jeu. Elle ne les affiche pas. » Tu ne dois voir aucun prénom ni aucun score. Si tu vois des scores, arrête et dis-le-moi.
2. Ouvre la page **Espace prof** du jeu. Le bouton **Ouvrir le tableur des scores** ouvre ton tableur. Un élève qui n'est pas connecté avec sroddier@gmail.com ne peut pas le lire : Google lui demande un accès, et tu ne le lui donnes pas.
3. Joue une partie jusqu'au bout, ou attends qu'un élève la termine. À la fin, le texte dit **Score envoyé au prof**. S'il dit que le score reste sur l'ordinateur, la ligne 11 est encore vide, ou le site n'a pas encore été republié. L'export CSV fonctionne dans les deux cas.
4. Reviens dans le tableur et appuie sur **F5**. L'onglet **Scores** a une nouvelle ligne. L'onglet **Meilleur score** a une ligne pour ce prénom et ce niveau.
5. Refais une partie avec le même prénom et le même niveau. **Scores** a deux lignes. **Meilleur score** garde le score le plus haut des deux. Si les deux scores sont égaux, il garde la première.
6. Une troisième partie est ajoutée dans **Scores**. Elle ne change pas la note, même si le score est plus haut. La colonne **Tentatives reçues** affiche 3. La note est la meilleure des deux premières tentatives.

## Ce que tu vois dans le tableur

Onglet **Scores**, toutes les tentatives, dans cet ordre :

Date, Prénom, Niveau, Version du jeu, Tentative, Score, Étoiles, Ao, Graine, % calculs justes, Identifiant, Badges obtenus, Nombre de badges, Points Ao, Points coût, Points TRS, Points calculs, Points bons de commande, Points dépassement, Points justesse, Note /20, TRS %, Coût global (€), Coût de référence (€), Oublis consignation, Rupture critique, O-VIB acheté.

La date est l'heure d'arrivée, à Paris. La colonne Tentative est numérotée par le script : 1, puis 2, puis 3, pour le même prénom et le même niveau. Le jeu n'envoie pas de classe : il n'y a pas de colonne Groupe.

Onglet **Meilleur score**, une ligne par élève et par niveau : la note. Colonnes :

Prénom, Niveau, Score, Tentative retenue, Étoiles, Ao, Date, Graine, % calculs justes, Version du jeu, Identifiant, Tentatives reçues, Badges obtenus, Nombre de badges, Points Ao, Points coût, Points TRS, Points calculs, Points bons de commande, Points dépassement, Points justesse, Note /20, TRS %, Coût global (€), Coût de référence (€), Oublis consignation, Rupture critique, O-VIB acheté.

« Badges obtenus » est une liste comme `F1, F2, F4`, vide au niveau 1. Au niveau 3, elle peut contenir `F9`, `F10`, `F11`, `Consignateur` et `Pilote`. « Nombre de badges » va de 0 à 8. Le détail des points est celui déjà affiché dans le jeu. Au niveau 1, seules « Points Ao », « Points coût », « Points justesse » et « Note /20 » sont remplies. Au niveau 2, « Points justesse » reste vide : la justesse est déjà coupée en « Points calculs », « Points bons de commande » et « Points dépassement ». Au niveau 3, « Points justesse » est remplie, et « Points calculs », « Points bons de commande » et « Points dépassement » restent vides. « Note /20 » est la note déjà calculée par le jeu (score sur 100 divisé par 5, arrondi au demi-point).

Les trois dernières colonnes ne se remplissent qu'au niveau 3. « Oublis consignation » compte les oublis, les mauvais types et les erreurs d'ordre. « Rupture critique » vaut `oui` si la partie s'est arrêtée pour une rupture non excusée, sinon `non`. « O-VIB acheté » vaut `oui` ou `non`. Au niveau 1 et au niveau 2, ces trois cellules restent vides.

Un envoi ancien, sans ces champs, reste accepté : les cellules restent vides. Si l'onglet a encore les titres d'avant les badges, les titres avec les badges mais sans le détail, ou les titres avec le détail mais sans les colonnes N3, le script ajoute les colonnes manquantes à la fin sans effacer les lignes déjà là. L'onglet **Meilleur score** recopie le détail de la tentative retenue.

Si tu effaces des lignes à la main dans **Scores**, les numéros de tentative déjà écrits ne changent pas. La note regarde toujours les tentatives 1 et 2. Pour remettre l'onglet **Meilleur score** d'accord avec ce qui reste : **Extensions** > **Apps Script**, en haut choisis la fonction `recalculerMeilleurScore`, puis **Exécuter**.

## Si tu modifies le script plus tard

1. Ouvre **Extensions** > **Apps Script** et recopie tout le fichier `apps-script/Code.gs` à la place de l'ancien.
2. **Déployer** > **Gérer les déploiements**.
3. Clique sur le crayon.
4. Version : **Nouvelle version**.
5. **Déployer**.

L'adresse `/exec` ne change pas. Tu n'as pas à retoucher `src/online/config.ts`. Ne crée pas un nouveau déploiement.

## Si quelque chose bloque

- **L'adresse /exec demande une autorisation, ou une erreur s'affiche.** Reprends l'étape 4. « Qui a accès » doit être **Tout le monde**, et l'adresse copiée doit finir par `/exec`.
- **La fin de partie dit que le score reste sur l'ordinateur.** La ligne 11 de `src/online/config.ts` est vide, ou le site n'a pas été republié depuis la modification. L'élève peut exporter le CSV. Le score reste aussi dans son navigateur et repartira quand l'adresse sera en place et qu'il rouvrira le jeu.
- **La page Espace prof dit que l'adresse n'est pas renseignée.** La ligne 14 est vide.
- **Le tableur s'est ouvert avec un autre compte Google.** Ferme-le. Recommence l'étape 1 avec sroddier@gmail.com, puis crée un nouveau tableur. Un tableur créé avec un autre compte n'est pas dans le bon Drive.
- **Les titres de colonnes sont cassés.** Recopie `apps-script/Code.gs` (étape 3). N'écris pas les titres à la main.

Le jeu n'envoie plus rien à Supabase. L'ancien projet peut rester en pause : il ne sert plus aux scores.
