# Carnet de vocabulaire

Une extension Chrome qui traduit les mots sélectionnés sur une page web en tenant compte de leur phrase d’origine. Enregistre les mots qui t’intéressent, puis révise-les avec des flashcards.

## Installation

1. Récupère le projet sur GitHub avec `git clone https://github.com/zak-ou/Extonsion_Carnet_Vocabulaire.git` ou **Code → Download ZIP**. Si tu as téléchargé le ZIP, décompresse-le.
2. Ouvre `chrome://extensions` et active le **Mode développeur**.
3. Clique sur **Charger l’extension non empaquetée** et sélectionne le dossier qui contient `manifest.json`.
4. Ouvre **Carnet de vocabulaire** depuis le menu des extensions, puis clique sur **Réglages IA**.

## Configuration de la traduction

Pour commencer avec Gemini, crée une clé dans [Google AI Studio](https://aistudio.google.com/apikey). Dans **Réglages IA**, sélectionne **Google Gemini**, choisis la langue cible, colle ta clé et clique sur **Enregistrer**. Le champ **Modèle** est facultatif.

| Fournisseur | Modèle par défaut | Où obtenir une clé |
| --- | --- | --- |
| Google Gemini | `gemini-3.5-flash-lite` | [Google AI Studio](https://aistudio.google.com/apikey) |
| Vertex AI Express | `gemini-2.5-flash` | [Console Google Cloud](https://console.cloud.google.com/vertex-ai/express-mode) |
| Groq | `llama-3.3-70b-versatile` | [Groq Console](https://console.groq.com/keys) |
| OpenRouter | `meta-llama/llama-3.3-70b-instruct:free` | [OpenRouter](https://openrouter.ai/keys) |

Choisis le fournisseur auprès duquel tu as créé ta clé. Les quotas et les modèles accessibles dépendent du fournisseur et de ton compte.

## Traduire et enregistrer

Sur une page web, sélectionne un mot ou une courte expression.

- **Traduire (IA)** ouvre un aperçu avec la traduction, l’explication, la nature grammaticale et les synonymes renvoyés par le modèle. Vérifie ou modifie la fiche avant de cliquer sur **Enregistrer**.
- **+ Direct (IA)** traduit et ajoute directement le mot au carnet. La bulle affiche **✓ Enregistré (IA)** quand l’ajout réussit.
- Le menu du clic droit propose aussi **Traduire et ajouter avec l’IA**.

Dans l’en-tête du carnet, le commutateur orange active l’extension. En gris, il met en pause la traduction, l’enregistrement, les rappels et le badge Chrome. Le carnet et ses réglages redeviennent accessibles dès que tu réactives l’extension. Tes fiches restent enregistrées.

## Réviser et exporter

- **Réviser** affiche les flashcards arrivées à échéance. Après avoir révélé la réponse, choisis si tu connais le mot ou si tu veux le revoir. Les révisions réussies espacent les rappels de 1, 3, 7, 14 puis 30 jours.
- **Carnet** permet de rechercher, filtrer et modifier les fiches. Le bouton **Auto IA** aide à compléter une fiche existante.
- **Exporter CSV (Anki)** et **Exporter JSON** permettent de récupérer une copie de tes fiches. Cette version propose l’export dans les deux formats.

## Données et mise à jour

Les fiches, les réglages et la clé API sont stockés localement dans le profil Chrome. Lorsque tu demandes une traduction, le fournisseur choisi reçoit le texte sélectionné et la phrase de contexte si elle a été récupérée.

Pour appliquer une modification du code en conservant le carnet, clique sur **Recharger** (↻) dans `chrome://extensions`, puis actualise la page où tu sélectionnes le mot. Si la bulle ne s’affiche pas, vérifie que le commutateur du carnet est orange.

**Supprimer** l’extension efface ses données locales. Exporte tes fiches avant toute désinstallation. Le carnet ne propose pas encore de bouton de réimportation.
