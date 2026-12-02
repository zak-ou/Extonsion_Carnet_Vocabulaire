# Carnet de vocabulaire en contexte

Extension Chrome (Manifest V3) pour capturer des mots ou expressions avec leur phrase réelle sur le Web et les réviser par flashcards à répétition espacée.

## Fonctionnalités

- **Capture directe sur la page Web** (`http://*/*` et `https://*/*`) :
  - Lors d'une sélection de texte, une barre flottante apparaît avec **`+ Vocabulaire`** (enregistrement en 1 clic) et **`+ Traduction`** (pour saisir la traduction sur place).
  - Extraction automatique de la **phrase complète autour du mot**, de la langue détectée (`<html lang>`) et de l'URL source.
  - Menu contextuel au clic droit : *Ajouter au carnet de vocabulaire*.
- **Révision par flashcards (répétition espacée)** :
  - Onglet **Réviser** affichant les mots à revoir aujourd'hui avec le mot mis en évidence dans sa phrase de contexte.
  - Révélation de la réponse, puis choix entre **À revoir** (rappel rapide) et **Connu** (intervalles progressifs : `1 j → 3 j → 7 j → 14 j → 30 j`).
  - Mode **Révision libre** lorsque tous les mots du jour ont été révisés.
- **Carnet & filtres** :
  - Ajouter, modifier et supprimer des mots avec confirmation.
  - Recherche insensible aux accents et à la casse (mot, traduction, phrase, lien), filtre par langue et par statut (*À revoir* / *Maîtrisé*).
  - **Export CSV (compatible Anki)** et **Export JSON**.
- **Badge sur l'icône** : affiche en permanence le nombre de mots à réviser, mis à jour à chaque changement et toutes les 30 minutes.
- **Design GitHub Primer** : thèmes clair et sombre automatiques selon le navigateur (`prefers-color-scheme`).

## Structure du projet

| Fichier | Rôle |
| --- | --- |
| `manifest.json` | Configuration Manifest V3, permissions (`storage`, `activeTab`, `contextMenus`, `alarms`), service worker et script de contenu. |
| `vocab-storage.js` | Helpers partagés (`vocabKeyPrefix`, `isWebLink`, `newWord`, `scheduleReview`, `writeWord`). |
| `popup.html` | Structure du popup (formulaire repliable, onglets *Réviser* et *Carnet*, filtres, export et dialogue de suppression). |
| `popup.css` | Style GitHub Primer avec mode clair/sombre automatique. |
| `popup.js` | Gestion des flashcards, CRUD du carnet, filtres, export CSV/JSON et synchronisation via `chrome.storage.onChanged`. |
| `background.js` | Menu contextuel, réception des captures `save-vocab`, alarme et badge de mots à réviser. |
| `content.js` | Extraction de la phrase de contexte et barre flottante isolée en Shadow DOM. |

## Installation (mode développeur)

1. Ouvrir `chrome://extensions` dans Chrome (ou `edge://extensions` dans Edge).
2. Activer le **Mode développeur**.
3. Cliquer sur **Charger l'extension non empaquetée** et sélectionner le dossier `extension_Carnet_vocabulaire`.
