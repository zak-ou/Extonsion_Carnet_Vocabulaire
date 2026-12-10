const editDialog = document.querySelector("#edit-dialog");
const form = document.querySelector("#word-form");
const editFeedback = document.querySelector("#edit-feedback");
const wordInput = document.querySelector("#word");
const languageSelect = document.querySelector("#language");
const translationInput = document.querySelector("#translation");
const noteInput = document.querySelector("#note");
const autoFillButton = document.querySelector("#auto-fill");
const sentenceInput = document.querySelector("#sentence");
const linkInput = document.querySelector("#link");
const saveButton = form.querySelector('button[type="submit"]');
const cancelEditButton = document.querySelector("#cancel-edit");
const openSettingsButton = document.querySelector("#open-settings");
const toggleCaptureButton = document.querySelector("#toggle-capture");
const popupMain = document.querySelector("main");
let captureEnabled;
const settingsDialog = document.querySelector("#settings-dialog");
const settingsForm = document.querySelector("#settings-form");
const aiProviderSelect = document.querySelector("#ai-provider");
const aiTargetLangSelect = document.querySelector("#ai-target-lang");
const aiKeyLink = document.querySelector("#ai-key-link");
const aiApiKeyInput = document.querySelector("#ai-api-key");
const aiModelInput = document.querySelector("#ai-model");
const cancelSettingsButton = document.querySelector("#cancel-settings");
const openRemindersButton = document.querySelector("#open-reminders");
const reminderDialog = document.querySelector("#reminder-dialog");
const reminderForm = document.querySelector("#reminder-form");
const reminderEnabledInput = document.querySelector("#reminder-enabled");
const reminderIntervalSelect = document.querySelector("#reminder-interval");
const reminderDurationSelect = document.querySelector("#reminder-duration");
const reminderModeSelect = document.querySelector("#reminder-mode");
const reminderPositionSelect = document.querySelector("#reminder-position");
const reminderFeedback = document.querySelector("#reminder-feedback");
const reminderPreviewButton = document.querySelector("#reminder-preview");
const cancelReminderButton = document.querySelector("#cancel-reminder");
const feedback = document.querySelector(".feedback");
const viewButtons = document.querySelectorAll("[data-view]");
const reviewPanel = document.querySelector("#review-panel");
const flashcardStage = document.querySelector("#flashcard-stage");
const reviewEmptyMessage = document.querySelector("#review-empty");
const listPanel = document.querySelector("#list-panel");
const listEmptyMessage = listPanel.querySelector(".empty");
const cardList = listPanel.querySelector(".cards");
const searchInput = document.querySelector("#search");
const languageFilter = document.querySelector("#language-filter");
const statusFilter = document.querySelector("#status-filter");
const exportBar = document.querySelector("#export-bar");
const exportCsvButton = document.querySelector("#export-csv");
const exportJsonButton = document.querySelector("#export-json");
const dueCountBadge = document.querySelector('[data-count="due"]');
const totalCountBadge = document.querySelector('[data-count="total"]');
const deleteDialog = document.querySelector("#delete-dialog");
const deleteMessage = document.querySelector("#delete-message");

const words = new Map();
let activeView = "review";
let listMessage = "Chargement du carnet…";
let editingId = null;
let deletingId = null;
let freePracticeMode = false;
let freePracticeCursor = 0;
let revealedCardId = null;

for (const button of viewButtons) {
  button.addEventListener("click", () => showView(button.dataset.view));
}
searchInput.addEventListener("input", renderList);
languageFilter.addEventListener("change", renderList);
statusFilter.addEventListener("change", renderList);
exportCsvButton.addEventListener("click", exportCsv);
exportJsonButton.addEventListener("click", exportJson);

function showView(view) {
  activeView = view;
  for (const button of viewButtons) {
    button.setAttribute("aria-pressed", String(button.dataset.view === view));
  }
  reviewPanel.hidden = view !== "review";
  listPanel.hidden = view !== "list";
  renderAll();
}

function clearValidation() {
  wordInput.setCustomValidity("");
  linkInput.setCustomValidity("");
  feedback.textContent = "";
  editFeedback.textContent = "";
}

function renderHighlightedSentence(container, sentence, word) {
  container.textContent = "";
  const cleanWord = word.trim();
  if (!cleanWord) {
    container.textContent = sentence;
    return;
  }

  const escaped = cleanWord.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const pattern = new RegExp(`(${escaped})`, "gi");
  const parts = sentence.split(pattern);

  for (const part of parts) {
    if (!part) continue;
    if (part.toLowerCase() === cleanWord.toLowerCase()) {
      const mark = document.createElement("mark");
      mark.className = "word-highlight";
      mark.textContent = part;
      container.append(mark);
    } else {
      container.append(document.createTextNode(part));
    }
  }
}

function createAction(label, action, className = "") {
  const button = document.createElement("button");
  button.type = "button";
  if (className) button.className = className;
  button.textContent = label;
  button.addEventListener("click", () => {
    if (!saveButton.disabled) return action();
  });
  return button;
}

function createWordElement(entry) {
  const item = document.createElement("li");

  const header = document.createElement("div");
  header.className = "card-head";
  const title = document.createElement("h3");
  title.textContent = entry.word;

  const badges = document.createElement("div");
  badges.className = "card-badges";
  const langBadge = document.createElement("span");
  langBadge.className = "lang-badge";
  langBadge.dataset.lang = entry.language || "Autre";
  langBadge.textContent = entry.language || "Autre";

  const statusBadge = document.createElement("span");
  const mastered = isWordMastered(entry);
  statusBadge.className = mastered ? "status-badge is-mastered" : "status-badge";
  statusBadge.textContent = mastered ? "Maîtrisé" : "À revoir";

  badges.append(langBadge, statusBadge);
  header.append(title, badges);
  item.append(header);

  if (entry.translation) {
    const translation = document.createElement("p");
    translation.className = "card-translation";
    translation.textContent = entry.translation;
    item.append(translation);
  }

  if (entry.note) {
    const note = document.createElement("p");
    note.className = "card-note";
    note.textContent = entry.note;
    item.append(note);
  }

  if (entry.sentence) {
    const sentence = document.createElement("p");
    sentence.className = "card-sentence";
    renderHighlightedSentence(sentence, entry.sentence, entry.word);
    item.append(sentence);
  }

  if (entry.link && isWebLink(entry.link)) {
    const link = document.createElement("a");
    link.className = "card-link";
    link.href = entry.link;
    link.textContent = entry.title || entry.link;
    link.title = entry.link;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    item.append(link);
  }

  const actions = document.createElement("div");
  actions.className = "card-actions";
  actions.append(
    createAction("Modifier", () => startEdit(entry)),
    createAction("Supprimer", () => confirmDeletion(entry), "action-delete")
  );
  item.append(actions);
  return item;
}

function updateCounts() {
  const now = Date.now();
  let due = 0;
  for (const entry of words.values()) {
    if (isWordDue(entry, now)) due++;
  }
  dueCountBadge.textContent = String(due);
  totalCountBadge.textContent = String(words.size);
}

function normalizeSearch(value) {
  return value.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "");
}

function renderList() {
  const query = normalizeSearch(searchInput.value.trim());
  const language = languageFilter.value;
  const status = statusFilter.value;

  const entries = [...words.values()]
    .filter(entry => !language || (entry.language || "Autre") === language)
    .filter(entry => {
      if (!status) return true;
      return status === "mastered" ? isWordMastered(entry) : !isWordMastered(entry);
    })
    .filter(entry => !query || [entry.word, entry.translation, entry.note, entry.sentence, entry.title, entry.link]
      .some(value => normalizeSearch(value || "").includes(query)))
    .sort((a, b) => b.createdAt - a.createdAt);

  cardList.replaceChildren(...entries.map(createWordElement));
  cardList.hidden = entries.length === 0;
  exportBar.hidden = words.size === 0;
  const noResults = query || language || status
    ? "Aucun mot ne correspond aux filtres."
    : "Aucun mot capturé. Sélectionne un mot sur une page Web pour l'enregistrer avec l'IA.";
  listEmptyMessage.textContent = cardList.hidden ? listMessage || noResults : "";
  listEmptyMessage.hidden = !cardList.hidden;
}

function renderReview() {
  if (words.size === 0) {
    freePracticeMode = false;
    flashcardStage.replaceChildren();
    reviewEmptyMessage.textContent = listMessage || "Sélectionne un mot sur une page Web et clique sur « ✨ Traduire (IA) » ou « + Direct (IA) ».";
    reviewEmptyMessage.hidden = false;
    return;
  }

  const now = Date.now();
  const dueEntries = [...words.values()]
    .filter(entry => isWordDue(entry, now))
    .sort((a, b) => (a.nextReviewAt ?? 0) - (b.nextReviewAt ?? 0));

  let queue = dueEntries;
  if (dueEntries.length === 0 && !freePracticeMode) {
    flashcardStage.replaceChildren();
    reviewEmptyMessage.textContent = "";
    const summary = document.createElement("p");
    summary.style.margin = "0";
    summary.textContent = "Tout est révisé pour aujourd'hui !";
    const actionWrap = document.createElement("div");
    actionWrap.className = "review-done-actions";
    const practiceButton = document.createElement("button");
    practiceButton.type = "button";
    practiceButton.textContent = "Réviser tout le carnet";
    practiceButton.addEventListener("click", () => {
      freePracticeMode = true;
      freePracticeCursor = 0;
      revealedCardId = null;
      renderReview();
    });
    actionWrap.append(practiceButton);
    reviewEmptyMessage.append(summary, actionWrap);
    reviewEmptyMessage.hidden = false;
    return;
  }

  if (freePracticeMode) {
    queue = [...words.values()].sort((a, b) => (a.nextReviewAt ?? 0) - (b.nextReviewAt ?? 0));
    if (freePracticeCursor >= queue.length) {
      freePracticeMode = false;
      revealedCardId = null;
      renderReview();
      return;
    }
  }

  const index = freePracticeMode ? freePracticeCursor : 0;
  const entry = queue[index];
  reviewEmptyMessage.hidden = true;

  const card = document.createElement("article");
  card.className = "flashcard";

  const meta = document.createElement("div");
  meta.className = "flashcard-meta";
  const progress = document.createElement("span");
  progress.textContent = freePracticeMode
    ? `Révision libre · ${index + 1} / ${queue.length}`
    : `${queue.length} mot${queue.length > 1 ? "s" : ""} à réviser`;

  const langBadge = document.createElement("span");
  langBadge.className = "lang-badge";
  langBadge.dataset.lang = entry.language || "Autre";
  langBadge.textContent = entry.language || "Autre";
  meta.append(progress, langBadge);

  const wordHeading = document.createElement("h2");
  wordHeading.className = "flashcard-word";
  wordHeading.textContent = entry.word;

  card.append(meta, wordHeading);

  if (entry.sentence) {
    const sentence = document.createElement("p");
    sentence.className = "card-sentence";
    renderHighlightedSentence(sentence, entry.sentence, entry.word);
    card.append(sentence);
  }

  const isRevealed = revealedCardId === entry.id;
  const answer = document.createElement("div");
  answer.className = "flashcard-answer";
  answer.hidden = !isRevealed;

  if (entry.translation) {
    const translation = document.createElement("p");
    translation.className = "flashcard-translation";
    translation.textContent = entry.translation;
    answer.append(translation);
  } else {
    const missing = document.createElement("p");
    missing.className = "flashcard-missing";
    missing.textContent = "Aucune traduction enregistrée.";
    answer.append(missing);
  }

  if (entry.note) {
    const note = document.createElement("p");
    note.className = "flashcard-note";
    note.textContent = entry.note;
    answer.append(note);
  }

  if (entry.link && isWebLink(entry.link)) {
    const link = document.createElement("a");
    link.className = "card-link";
    link.href = entry.link;
    link.textContent = entry.title || entry.link;
    link.title = entry.link;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    answer.append(link);
  }

  const actions = document.createElement("div");
  actions.className = "flashcard-actions";

  if (!isRevealed) {
    const revealButton = document.createElement("button");
    revealButton.type = "button";
    revealButton.className = "btn-primary";
    revealButton.textContent = "Voir la réponse";
    revealButton.addEventListener("click", () => {
      revealedCardId = entry.id;
      renderReview();
    });
    const editButton = createAction("Modifier", () => startEdit(entry), "btn-edit-inline");
    actions.append(revealButton, editButton);
  } else {
    const nextIndex = Math.min((entry.intervalIndex ?? -1) + 1, REVIEW_INTERVALS_DAYS.length - 1);
    const nextDays = REVIEW_INTERVALS_DAYS[nextIndex];
    const againButton = createAction("À revoir", () => submitReview(entry, false), "btn-requeue");
    const knownButton = createAction(
      `Connu (+${nextDays} j)`,
      () => submitReview(entry, true),
      "btn-primary"
    );
    const editButton = createAction("Modifier", () => startEdit(entry), "btn-edit-inline");
    actions.append(againButton, knownButton, editButton);
  }

  card.append(answer, actions);
  flashcardStage.replaceChildren(card);
}

async function submitReview(entry, remembered) {
  const updated = scheduleReview(entry, remembered);
  await runMutation(async () => {
    await writeWord(updated);
    words.set(updated.id, updated);
    revealedCardId = null;
    if (freePracticeMode) freePracticeCursor++;
    renderAll();
  }, "Impossible d’enregistrer la révision.");
}

function renderAll() {
  updateCounts();
  renderList();
  renderReview();
}

function startEdit(entry) {
  editingId = entry.id;
  wordInput.value = entry.word || "";
  languageSelect.value = entry.language || "Anglais";
  translationInput.value = entry.translation || "";
  noteInput.value = entry.note || "";
  sentenceInput.value = entry.sentence || "";
  linkInput.value = entry.link || "";

  clearValidation();
  editDialog.showModal();
  wordInput.focus();
}

function resetEditDialog() {
  editingId = null;
  form.reset();
  clearValidation();
  if (editDialog.open) editDialog.close();
}

async function runMutation(action, errorMessage) {
  saveButton.disabled = true;
  cancelEditButton.disabled = true;
  try {
    await action();
  } catch {
    feedback.textContent = errorMessage;
  } finally {
    saveButton.disabled = false;
    cancelEditButton.disabled = false;
  }
}

function confirmDeletion(entry) {
  deletingId = entry.id;
  deleteMessage.textContent = `Le mot « ${entry.word} » sera supprimé définitivement.`;
  deleteDialog.returnValue = "";
  deleteDialog.showModal();
}

deleteDialog.addEventListener("close", () => {
  const id = deletingId;
  deletingId = null;
  if (!id || deleteDialog.returnValue !== "delete" || saveButton.disabled) return;

  return runMutation(async () => {
    await chrome.storage.local.remove(vocabKeyPrefix + id);
    words.delete(id);
    if (editingId === id) resetEditDialog();
    renderAll();
    feedback.textContent = "Mot supprimé.";
  }, "Impossible de supprimer ce mot. Réessaie.");
});

editDialog.addEventListener("close", () => {
  editingId = null;
  form.reset();
  editFeedback.textContent = "";
});

form.addEventListener("input", clearValidation);

cancelEditButton.addEventListener("click", () => {
  resetEditDialog();
});

form.addEventListener("submit", async event => {
  event.preventDefault();
  if (saveButton.disabled || !editingId) return;

  const word = wordInput.value.trim();
  const translation = translationInput.value.trim();
  const note = noteInput.value.trim();
  const sentence = sentenceInput.value.trim();
  const link = linkInput.value.trim();

  if (!word) {
    wordInput.setCustomValidity("Saisis un mot ou une expression.");
    wordInput.reportValidity();
    return;
  }
  if (link && !isWebLink(link)) {
    linkInput.setCustomValidity("Saisis un lien qui commence par https:// ou http://.");
    linkInput.reportValidity();
    return;
  }

  const existing = words.get(editingId);
  if (!existing) {
    resetEditDialog();
    return;
  }

  const entry = {
    ...existing,
    word,
    language: languageSelect.value,
    translation,
    note,
    sentence,
    link
  };

  await runMutation(async () => {
    await writeWord(entry);
    words.set(entry.id, entry);
    resetEditDialog();
    renderAll();
    feedback.textContent = "Modifications enregistrées.";
  }, "Impossible d’enregistrer les modifications.");
});

function renderCaptureToggle(enabled) {
  captureEnabled = enabled;
  toggleCaptureButton.setAttribute("aria-checked", String(enabled));
  toggleCaptureButton.title = enabled ? "Mettre l’extension en pause" : "Réactiver l’extension";
  popupMain.toggleAttribute("data-extension-paused", !enabled);
  if (!enabled) {
    for (const dialog of [editDialog, deleteDialog, settingsDialog, reminderDialog]) {
      if (dialog.open) dialog.close("cancel");
    }
  }
}

toggleCaptureButton.addEventListener("click", async () => {
  toggleCaptureButton.disabled = true;
  try {
    const enabled = !captureEnabled;
    await chrome.storage.local.set({ [captureEnabledKey]: enabled });
    renderCaptureToggle(await isCaptureEnabled());
  } catch {
    feedback.textContent = "Impossible de modifier l’état de l’extension.";
  } finally {
    toggleCaptureButton.disabled = false;
  }
});

chrome.storage.onChanged.addListener((changes, areaName) => {
  if (areaName !== "local") return;
  if (changes[captureEnabledKey]) {
    renderCaptureToggle(changes[captureEnabledKey].newValue !== false);
  }
  if (changes[reminderSettingsKey]) {
    renderReminderButton(normalizeReminderSettings(changes[reminderSettingsKey].newValue));
  }
  let changed = false;
  for (const [key, { newValue }] of Object.entries(changes)) {
    if (!key.startsWith(vocabKeyPrefix)) continue;
    const id = key.slice(vocabKeyPrefix.length);
    if (newValue) words.set(id, newValue);
    else words.delete(id);
    changed = true;
  }
  if (changed) renderAll();
});

isCaptureEnabled().then(async enabled => {
  if (captureEnabled === undefined) renderCaptureToggle(enabled);
  toggleCaptureButton.disabled = false;
  if (captureEnabled && new URLSearchParams(window.location.search).get("settings") === "1") {
    await openSettingsModal();
  }
}).catch(() => {
  feedback.textContent = "Impossible de charger les réglages de l’extension.";
});

async function loadWords() {
  try {
    const entries = await chrome.storage.local.get(null);
    for (const [key, entry] of Object.entries(entries)) {
      if (key.startsWith(vocabKeyPrefix)) words.set(entry.id, entry);
    }
    listMessage = "";
  } catch {
    listMessage = "Impossible de charger le carnet.";
  }
  renderAll();
}

function downloadFile(filename, content, mimeType) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function escapeCsvCell(value) {
  const str = String(value ?? "");
  return `"${str.replace(/"/g, '""')}"`;
}

function exportCsv() {
  if (words.size === 0) return;
  const rows = [
    ["Mot", "Traduction", "Note", "Phrase de contexte", "Langue", "Lien"].map(escapeCsvCell).join(",")
  ];
  const entries = [...words.values()].sort((a, b) => b.createdAt - a.createdAt);
  for (const entry of entries) {
    rows.push([
      entry.word,
      entry.translation,
      entry.note || "",
      entry.sentence,
      entry.language,
      entry.link
    ].map(escapeCsvCell).join(","));
  }
  downloadFile("vocabulaire-contexte.csv", `\uFEFF${rows.join("\r\n")}`, "text/csv;charset=utf-8");
  feedback.textContent = "Export CSV téléchargé.";
}

function updateProviderFields() {
  const provider = aiProviderSelect.value;
  const info = PROVIDER_DEFAULTS[provider] || PROVIDER_DEFAULTS.gemini;
  aiKeyLink.href = info.keyUrl;
  aiModelInput.placeholder = info.defaultModel;
  aiApiKeyInput.placeholder = provider === "groq" ? "gsk_…" : provider === "openrouter" ? "sk-or-…" : "Clé API Google";
}

async function openSettingsModal() {
  const settings = await getAiSettings();
  if (!captureEnabled) return;
  aiProviderSelect.value = settings.provider || "gemini";
  aiTargetLangSelect.value = settings.targetLang || "fr";
  aiApiKeyInput.value = settings.apiKey || "";
  aiModelInput.value = settings.model || "";
  updateProviderFields();
  settingsDialog.showModal();
  if (!settings.apiKey) aiApiKeyInput.focus();
}

aiProviderSelect.addEventListener("change", updateProviderFields);

openSettingsButton.addEventListener("click", openSettingsModal);

cancelSettingsButton.addEventListener("click", () => {
  settingsDialog.close("cancel");
});

settingsForm.addEventListener("submit", async event => {
  event.preventDefault();
  const apiKey = aiApiKeyInput.value.trim();
  if (!apiKey) {
    aiApiKeyInput.setCustomValidity("Saisis ta clé API gratuite pour activer l’IA.");
    aiApiKeyInput.reportValidity();
    return;
  }
  aiApiKeyInput.setCustomValidity("");

  await saveAiSettings({
    provider: aiProviderSelect.value,
    targetLang: aiTargetLangSelect.value,
    apiKey,
    model: aiModelInput.value
  });
  settingsDialog.close("save");
  feedback.textContent = "Clé et réglages IA enregistrés.";
});

aiApiKeyInput.addEventListener("input", () => aiApiKeyInput.setCustomValidity(""));

function formatReminderEvery(minutes) {
  if (minutes >= 60) return "toutes les heures";
  if (minutes <= 1) return "toutes les minutes";
  return `toutes les ${minutes} minutes`;
}

function renderReminderButton(settings) {
  openRemindersButton.textContent = settings.enabled ? "🔔" : "🔕";
  openRemindersButton.classList.toggle("is-off", !settings.enabled);
  openRemindersButton.title = settings.enabled
    ? `Rappels activés : ${formatReminderEvery(settings.intervalMinutes)}`
    : "Rappels automatiques en pause";
}

function fillReminderForm(settings) {
  reminderEnabledInput.checked = settings.enabled;
  reminderIntervalSelect.value = String(settings.intervalMinutes);
  reminderDurationSelect.value = String(settings.durationSec);
  reminderModeSelect.value = settings.mode;
  reminderPositionSelect.value = settings.position;
}

function readReminderForm() {
  return normalizeReminderSettings({
    enabled: reminderEnabledInput.checked,
    intervalMinutes: Number(reminderIntervalSelect.value),
    durationSec: Number(reminderDurationSelect.value),
    mode: reminderModeSelect.value,
    position: reminderPositionSelect.value
  });
}

function reminderFailureMessage(reason) {
  switch (reason) {
    case "empty":
      return "Ajoute d’abord au moins un mot au carnet.";
    case "no-tab":
      return "Ouvre un onglet web, puis réessaie.";
    case "no-page":
      return "Cet onglet ne peut pas afficher le rappel. Actualise la page ou ouvre un site web, puis réessaie.";
    case "busy":
      return "Un rappel est déjà en cours.";
    default:
      return "Impossible d’afficher l’exemple pour le moment.";
  }
}

async function openReminderModal() {
  const settings = await getReminderSettings();
  if (!captureEnabled) return;
  reminderFeedback.textContent = "";
  fillReminderForm(settings);
  reminderDialog.showModal();
}

openRemindersButton.addEventListener("click", () => {
  openReminderModal().catch(() => {
    feedback.textContent = "Impossible d’ouvrir les réglages des rappels.";
  });
});

cancelReminderButton.addEventListener("click", () => {
  reminderDialog.close("cancel");
});

reminderDialog.addEventListener("close", () => {
  reminderFeedback.textContent = "";
});

reminderForm.addEventListener("submit", async event => {
  event.preventDefault();
  const settings = readReminderForm();
  try {
    await saveReminderSettings(settings);
    renderReminderButton(settings);
    reminderDialog.close("save");
    feedback.textContent = settings.enabled
      ? `Rappels enregistrés : un mot ${formatReminderEvery(settings.intervalMinutes)}.`
      : "Rappels automatiques mis en pause.";
  } catch {
    reminderFeedback.textContent = "Impossible d’enregistrer ces réglages.";
  }
});

reminderPreviewButton.addEventListener("click", async () => {
  reminderPreviewButton.disabled = true;
  reminderFeedback.textContent = "";
  try {
    const settings = readReminderForm();
    await saveReminderSettings(settings);
    renderReminderButton(settings);
    const response = await chrome.runtime.sendMessage({ type: "show-reminder-now", force: true });
    if (response?.ok) {
      reminderDialog.close("preview");
      window.close();
    } else {
      reminderFeedback.textContent = reminderFailureMessage(response?.reason);
    }
  } catch {
    reminderFeedback.textContent = "Impossible d’afficher l’exemple.";
  } finally {
    reminderPreviewButton.disabled = false;
  }
});

autoFillButton.addEventListener("click", async () => {
  const word = wordInput.value.trim();
  if (!word) {
    wordInput.setCustomValidity("Saisis d'abord un mot ou une expression.");
    wordInput.reportValidity();
    return;
  }

  autoFillButton.disabled = true;
  const previousLabel = autoFillButton.textContent;
  autoFillButton.textContent = "Analyse IA…";
  try {
    const langCodeMap = {
      Anglais: "en",
      Espagnol: "es",
      Allemand: "de",
      Français: "fr",
      Autre: ""
    };
    const response = await chrome.runtime.sendMessage({
      type: "analyze-vocab",
      word,
      sentence: sentenceInput.value.trim(),
      langCode: langCodeMap[languageSelect.value] ?? ""
    });

    if (response?.ok && response.result) {
      const { translation, note, example, language, providerLabel } = response.result;
      if (translation) translationInput.value = translation;
      if (note) noteInput.value = note;
      if (!sentenceInput.value.trim() && example) sentenceInput.value = example;
      if (language) languageSelect.value = language;
      editFeedback.textContent = `Analyse IA terminée (${providerLabel}).`;
    } else if (response?.needsApiKey) {
      resetEditDialog();
      feedback.textContent = response.error || "Configure ta clé API IA.";
      await openSettingsModal();
    } else {
      editFeedback.textContent = response?.error || "Impossible d’analyser ce mot avec l’IA.";
    }
  } catch {
    editFeedback.textContent = "Erreur lors de l’appel à l’IA.";
  } finally {
    autoFillButton.textContent = previousLabel;
    autoFillButton.disabled = false;
  }
});

function exportJson() {
  if (words.size === 0) return;
  const entries = [...words.values()].sort((a, b) => b.createdAt - a.createdAt);
  downloadFile("vocabulaire-contexte.json", JSON.stringify(entries, null, 2), "application/json;charset=utf-8");
  feedback.textContent = "Export JSON téléchargé.";
}

loadWords();

getReminderSettings().then(settings => {
  renderReminderButton(settings);
}).catch(() => {
  openRemindersButton.title = "Rappels indisponibles";
});
