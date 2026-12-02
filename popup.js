const form = document.querySelector("#word-form");
const toggleFormButton = document.querySelector("#toggle-form");
const formTitle = document.querySelector("#form-title");
const wordInput = document.querySelector("#word");
const languageSelect = document.querySelector("#language");
const translationInput = document.querySelector("#translation");
const sentenceInput = document.querySelector("#sentence");
const linkInput = document.querySelector("#link");
const captureButton = document.querySelector("#capture-page");
const saveButton = form.querySelector('button[type="submit"]');
const cancelEditButton = document.querySelector("#cancel-edit");
const feedback = document.querySelector(".feedback");
const viewButtons = document.querySelectorAll("[data-view]");
const reviewPanel = document.querySelector("#review-panel");
const listPanel = document.querySelector("#list-panel");
const listEmptyMessage = listPanel.querySelector(".empty");
const cardList = listPanel.querySelector(".cards");
const searchInput = document.querySelector("#search");
const languageFilter = document.querySelector("#language-filter");
const statusFilter = document.querySelector("#status-filter");
const dueCountBadge = document.querySelector('[data-count="due"]');
const totalCountBadge = document.querySelector('[data-count="total"]');
const deleteDialog = document.querySelector("#delete-dialog");
const deleteMessage = document.querySelector("#delete-message");

const words = new Map();
let activeView = "review";
let listMessage = "Chargement du carnet…";
let editingId = null;
let deletingId = null;
let capturedPageTitle = "";

for (const button of viewButtons) {
  button.addEventListener("click", () => showView(button.dataset.view));
}
searchInput.addEventListener("input", renderList);
languageFilter.addEventListener("change", renderList);
statusFilter.addEventListener("change", renderList);

toggleFormButton.addEventListener("click", () => {
  if (form.hidden) {
    setFormOpen(true);
    wordInput.focus();
  } else {
    resetForm({ close: true });
  }
});

function setFormOpen(open) {
  form.hidden = !open;
  toggleFormButton.setAttribute("aria-expanded", String(open));
  toggleFormButton.classList.toggle("is-open", open);
  toggleFormButton.textContent = open ? "Fermer" : "+ Ajouter un mot";
}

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
    .filter(entry => !query || [entry.word, entry.translation, entry.sentence, entry.title, entry.link]
      .some(value => normalizeSearch(value || "").includes(query)))
    .sort((a, b) => b.createdAt - a.createdAt);

  cardList.replaceChildren(...entries.map(createWordElement));
  cardList.hidden = entries.length === 0;
  const noResults = query || language || status
    ? "Aucun mot ne correspond aux filtres."
    : "Aucun mot enregistré.";
  listEmptyMessage.textContent = cardList.hidden ? listMessage || noResults : "";
  listEmptyMessage.hidden = !cardList.hidden;
}

function renderAll() {
  updateCounts();
  renderList();
  const reviewEmpty = reviewPanel.querySelector(".empty");
  if (reviewEmpty) {
    reviewEmpty.textContent = words.size === 0
      ? "Ajoute des mots pour commencer tes révisions."
      : "Mode flashcards prêt à être activé.";
  }
}

function startEdit(entry) {
  setFormOpen(true);
  editingId = entry.id;
  capturedPageTitle = entry.title || "";
  formTitle.textContent = "Modifier le mot";
  captureButton.hidden = true;
  cancelEditButton.hidden = false;

  wordInput.value = entry.word || "";
  languageSelect.value = entry.language || "Anglais";
  translationInput.value = entry.translation || "";
  sentenceInput.value = entry.sentence || "";
  linkInput.value = entry.link || "";

  clearValidation();
  window.scrollTo({ top: 0, behavior: "smooth" });
  wordInput.focus();
}

function resetForm({ close = false } = {}) {
  editingId = null;
  capturedPageTitle = "";
  form.reset();
  clearValidation();
  formTitle.textContent = "Nouveau mot";
  captureButton.hidden = false;
  cancelEditButton.hidden = true;
  if (close) setFormOpen(false);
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
    if (editingId === id) resetForm({ close: true });
    renderAll();
    feedback.textContent = "Mot supprimé.";
  }, "Impossible de supprimer ce mot. Réessaie.");
});

form.addEventListener("input", clearValidation);

captureButton.addEventListener("click", async () => {
  captureButton.disabled = true;
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (editingId !== null) return;
    if (!isWebLink(tab?.url)) {
      feedback.textContent = "Ouvre une page Web en HTTP ou HTTPS pour la capturer.";
      return;
    }

    capturedPageTitle = tab.title?.trim() || "";
    linkInput.value = tab.url;
    clearValidation();
    wordInput.focus();
  } catch {
    feedback.textContent = "Impossible de capturer la page.";
  } finally {
    captureButton.disabled = false;
  }
});

cancelEditButton.addEventListener("click", () => {
  resetForm({ close: true });
  toggleFormButton.focus();
});

form.addEventListener("submit", async event => {
  event.preventDefault();
  if (saveButton.disabled) return;

  const word = wordInput.value.trim();
  const translation = translationInput.value.trim();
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
  const entry = existing
    ? {
        ...existing,
        word,
        language: languageSelect.value,
        translation,
        sentence,
        link,
        title: link === existing.link ? existing.title : capturedPageTitle
      }
    : newWord({
        word,
        language: languageSelect.value,
        translation,
        sentence,
        title: capturedPageTitle,
        link
      });

  await runMutation(async () => {
    await writeWord(entry);
    words.set(entry.id, entry);
    resetForm({ close: true });
    showView("list");
    feedback.textContent = existing ? "Modifications enregistrées." : "Mot enregistré dans le carnet.";
  }, "Impossible d’enregistrer le mot. Réessaie.");
});

chrome.storage.onChanged.addListener((changes, areaName) => {
  if (areaName !== "local") return;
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

async function loadWords() {
  try {
    const entries = await chrome.storage.local.get(null);
    for (const [key, entry] of Object.entries(entries)) {
      if (key.startsWith(vocabKeyPrefix)) words.set(entry.id, entry);
    }
    listMessage = "";
    saveButton.disabled = false;
    if (words.size === 0) setFormOpen(true);
  } catch {
    listMessage = "Impossible de charger le carnet.";
  }
  renderAll();
}

loadWords();
