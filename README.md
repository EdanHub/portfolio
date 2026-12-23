# Outils qualité

Recueil d'outils qualité génériques, développés au fil des projets et pensés pour être
réutilisés d'un contexte à l'autre. Chaque outil est un fichier HTML autonome : il
fonctionne dans le navigateur, hors ligne, sans compte ni installation, et ses données
restent sur le poste de l'utilisateur.

## Outils

| N° | Outil | Usage | Dossier |
|----|-------|-------|---------|
| 01 | **Arbre des causes** | Analyse de causes (5M / 8M), contrôle de l'analyse, bibliothèque de causes, retour d'expérience. Exports PDF, Word, Visio, Excel, SVG, PNG. | [`outils/arbre-des-causes/`](outils/arbre-des-causes/) |
| 02 | **Audit interne ISO 19443** | Préparation, plan d'audit, checklist terrain, constats, vérification avant émission et rapport Word ou PDF. Référentiel ISO 9001 / ISO 19443 intégré, import Excel / CSV. | [`outils/audit-iso19443/`](outils/audit-iso19443/) |
| 03 | **Visite terrain Gemba** | Gemba walk qualité et sûreté sur téléphone : grille de 67 points en 15 thèmes, photos, suites données aux écarts, compte rendu Word ou PDF, pilotage multi-visites et export Excel. | [`outils/visite-gemba/`](outils/visite-gemba/) |

## Utilisation

- **En ligne** : ouvrir la page d'accueil du site, puis l'outil voulu.
- **Hors ligne** : télécharger le fichier `index.html` de l'outil et l'ouvrir dans Edge,
  Chrome ou Firefox.
- **Sauvegarde et partage** : chaque outil exporte et importe sa base en JSON.

Par défaut, aucune donnée n'est envoyée : tout est stocké dans le navigateur (`localStorage`,
et IndexedDB pour les photos de la visite Gemba). Seule exception, facultative : la visite
Gemba peut envoyer ses comptes rendus vers un flux Power Automate configuré par l'organisation.

## Langues

Le site et les outils s'affichent en français ou en anglais. Le bouton **FR / EN** de
l'en-tête change la langue ; le choix est mémorisé dans le navigateur et partagé entre le
site et les outils. Sans choix enregistré, la langue suit celle du navigateur. Un lien peut
imposer la langue : ajouter `?lang=en` ou `?lang=fr` à l'adresse.

Les textes sont écrits en français dans les pages ; la traduction anglaise se trouve :

- pour le site, dans `assets/i18n.js` ;
- pour chaque outil, dans le bloc « LANGUE » en tête de son script (`I18N_EN` pour les
  textes fixes, `I18N_RX` pour les phrases avec nombres ou noms).

Ajouter ou modifier un texte français demande d'ajouter sa traduction au même endroit, sinon
il reste en français dans la version anglaise. Les exports (Word, Excel, PDF, Visio) suivent
la langue choisie ; les données déjà saisies ne sont pas traduites.

## Adresses

| Adresse | Contenu |
|---------|---------|
| `/outils/` | Catalogue des outils, sans nom ni profil : lien à donner aux collaborateurs |
| `/` | Hub : portfolio (outils), sport et champignons |
| `/sport/` | Surchauffe, suivi de musculation |
| `/champignons/` | Cueillette sûre : carte, encyclopédie et contrôle de récolte |

Les pages des outils ne citent pas l'auteur. Leur lien « ← Outils » ramène à la page
d'accueil d'où vient le visiteur.

## Structure

```
index.html              hub vers outils/, sport/ et champignons/
outils/index.html       catalogue des outils
outils/<outil>/         un dossier par outil (index.html autonome)
sport/                  application Surchauffe, autonome
champignons/            application Cueillette sûre, autonome
assets/                 feuille de style, script, traduction (i18n.js) et icônes communs au site
```

Pour ajouter un outil : déposer son fichier dans `outils/<nom>/index.html`, puis ajouter
une ligne au catalogue (modèle `outil-NN`) dans `outils/index.html` et dans l'autre page
d'accueil du site, ainsi qu'à la table ci-dessus.
