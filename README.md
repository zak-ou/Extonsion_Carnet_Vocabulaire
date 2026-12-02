# Carnet de vocabulaire en contexte

Extension Chrome (Manifest V3) pilotée par **l'IA** pour capturer des mots ou expressions avec leur phrase réelle sur le Web, obtenir instantanément traduction contextuelle, nature grammaticale, explication et synonymes, puis réviser par flashcards à répétition espacée.

## Modèles IA gratuits supportés

- **Google Gemini (`gemini-2.5-flash`) — Recommandé** : meilleur rapport qualité / rapidité / quota gratuit pour la traduction en contexte et les explications multilingues.
  - Clé API gratuite : [Google AI Studio](https://aistudio.google.com/apikey)
- **Groq (`llama-3.3-70b-versatile`)** : inférence ultra-rapide avec quota gratuit quotidien.
  - Clé API gratuite : [Groq Console](https://console.groq.com/keys)
- **OpenRouter (`meta-llama/llama-3.3-70b-instruct:free`)** : accès unifié aux modèles `:free`.
  - Clé API gratuite : [OpenRouter Keys](https://openrouter.ai/keys)

## Fonctionnalités

- **Analyse & traduction obligatoirement par l'IA** :
  - À chaque sélection sur une page Web (`http://*/*` et `https://*/*`), la bulle flottante propose **`✨ Traduire (IA)`** (aperçu éditable pré-rempli avec traduction, langue détectée, nature + explication + synonymes et phrase de contexte) et **`+ Direct (IA)`** (traduit via l'IA et enregistre directement).
  - Menu contextuel au clic droit : *Traduire et ajouter avec l’IA*.
  - Fenêtre d'édition (`Modifier`) dans le popup avec bouton **`✨ Auto IA`** pour retoucher un mot déjà capturé.
- **Révision par flashcards (répétition espacée)** :
  - Onglet **Réviser** affichant les mots à revoir aujourd'hui avec le mot mis en évidence dans sa phrase de contexte.
  - Révélation de la réponse (traduction, explication/synonymes, lien source), puis choix **À revoir** ou **Connu** (`1 j → 3 j → 7 j → 14 j → 30 j`).
  - Mode **Révision libre** lorsque tous les mots du jour ont été révisés.
- **Carnet, filtres & export** :
  - Recherche insensible aux accents et à la casse, filtres par langue et par statut (*À revoir* / *Maîtrisé*).
  - **Export CSV (compatible Anki)** et **Export JSON**.
- **Badge sur l'icône** : nombre de mots à réviser en permanence sur l'icône Chrome.
- **Design GitHub Primer** : thèmes clair et sombre automatiques selon le navigateur (`prefers-color-scheme`).

## Installation (mode développeur)

1. Ouvrir `chrome://extensions` dans Chrome (ou `edge://extensions` dans Edge).
2. Activer le **Mode développeur**.
3. Cliquer sur **Charger l'extension non empaquetée** et sélectionner `extension_Carnet_vocabulaire`.
4. Cliquer sur **`⚙ Réglages IA`** en haut du popup pour coller ta clé API gratuite (ex. Google AI Studio).
