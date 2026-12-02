# Carnet de vocabulaire en contexte

Extension Chrome (Manifest V3) pour capturer des mots ou expressions avec leur phrase réelle sur le Web, obtenir une traduction/définition automatique via APIs gratuites (sans clé ou avec clé Gemini/Groq), et réviser par flashcards à répétition espacée.

## Fonctionnalités

- **Analyse & traduction automatiques (APIs gratuites + option LLM)** :
  - **Par défaut sans aucune clé API** : utilise **MyMemory Translation API** + **Free Dictionary API** pour pré-remplir la traduction, la nature du mot, la phonétique et la définition.
  - **Option LLM gratuit (réglage `IA` dans le popup)** : prise en charge de **Google Gemini** (`gemini-2.5-flash`) et **Groq** (`llama-3.1-8b-instant`) avec votre propre clé API gratuite pour obtenir une traduction contextuelle et une explication adaptée à la phrase (avec bascule automatique sur les APIs gratuites en cas d'erreur).
- **Capture directe sur la page Web** (`http://*/*` et `https://*/*`) :
  - Lors d'une sélection de texte, une barre flottante propose **`✨ Analyser`** (ouvre un aperçu pré-rempli et éditable avant d'enregistrer) et **`+ Direct`** (enregistre immédiatement en arrière-plan).
  - Extraction automatique de la **phrase complète autour du mot**, de la langue détectée (`<html lang>`) et de l'URL source.
  - Menu contextuel au clic droit : *Ajouter au carnet de vocabulaire*.
- **Révision par flashcards (répétition espacée)** :
  - Onglet **Réviser** affichant les mots à revoir aujourd'hui avec le mot mis en évidence dans sa phrase de contexte.
  - Révélation de la réponse (traduction, note/définition, lien source), puis choix entre **À revoir** et **Connu** (`1 j → 3 j → 7 j → 14 j → 30 j`).
  - Mode **Révision libre** lorsque tous les mots du jour ont été révisés.
- **Carnet, filtres & export** :
  - Ajouter, modifier, auto-remplir (`✨ Auto`) et supprimer des mots avec confirmation.
  - Recherche insensible aux accents et à la casse (mot, traduction, note, phrase, lien), filtre par langue et par statut (*À revoir* / *Maîtrisé*).
  - **Export CSV (compatible Anki)** et **Export JSON**.
- **Badge sur l'icône** : affiche en permanence le nombre de mots à réviser, mis à jour à chaque changement et toutes les 30 minutes.
- **Design GitHub Primer** : thèmes clair et sombre automatiques selon le navigateur (`prefers-color-scheme`).

## Structure du projet

| Fichier | Rôle |
| --- | --- |
| `manifest.json` | Configuration Manifest V3, permissions (`storage`, `activeTab`, `contextMenus`, `alarms`), `host_permissions`, service worker et script de contenu. |
| `vocab-storage.js` | Helpers partagés (`vocabKeyPrefix`, `isWebLink`, `newWord`, `scheduleReview`, `writeWord`). |
| `ai-service.js` | Service d'analyse et de traduction (APIs gratuites MyMemory + Free Dictionary, et providers optionnels Gemini / Groq). |
| `popup.html` | Structure du popup (formulaire, réglages IA, onglets *Réviser* et *Carnet*, filtres, export et dialogues). |
| `popup.css` | Style GitHub Primer avec mode clair/sombre automatique. |
| `popup.js` | Gestion des flashcards, CRUD, bouton `✨ Auto`, réglages IA, filtres, export CSV/JSON et synchronisation. |
| `background.js` | Menu contextuel, analyse/enregistrement en arrière-plan, alarme et badge de mots à réviser. |
| `content.js` | Extraction de la phrase de contexte et bulle flottante avec aperçu pré-rempli en Shadow DOM. |

## Installation (mode développeur)

1. Ouvrir `chrome://extensions` dans Chrome (ou `edge://extensions` dans Edge).
2. Activer le **Mode développeur**.
3. Cliquer sur **Charger l'extension non empaquetée** et sélectionner le dossier `extension_Carnet_vocabulaire`.
