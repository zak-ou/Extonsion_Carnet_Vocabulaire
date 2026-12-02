const form = document.querySelector("#word-form");
const toggleFormButton = document.querySelector("#toggle-form");
const viewButtons = document.querySelectorAll("[data-view]");
const reviewPanel = document.querySelector("#review-panel");
const listPanel = document.querySelector("#list-panel");
const dueCountBadge = document.querySelector('[data-count="due"]');
const totalCountBadge = document.querySelector('[data-count="total"]');
const words = new Map();
let activeView = "review";

for (const button of viewButtons) {
  button.addEventListener("click", () => showView(button.dataset.view));
}

toggleFormButton.addEventListener("click", () => {
  const open = form.hidden;
  form.hidden = !open;
  toggleFormButton.setAttribute("aria-expanded", String(open));
  toggleFormButton.classList.toggle("is-open", open);
  toggleFormButton.textContent = open ? "Fermer" : "+ Ajouter un mot";
});

function showView(view) {
  activeView = view;
  for (const button of viewButtons) {
    button.setAttribute("aria-pressed", String(button.dataset.view === view));
  }
  reviewPanel.hidden = view !== "review";
  listPanel.hidden = view !== "list";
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

async function loadWords() {
  const entries = await chrome.storage.local.get(null);
  for (const [key, entry] of Object.entries(entries)) {
    if (key.startsWith(vocabKeyPrefix)) words.set(entry.id, entry);
  }
  updateCounts();
  reviewPanel.querySelector(".empty").textContent = "Aucun mot à réviser pour le moment.";
  listPanel.querySelector(".empty").textContent = "Aucun mot enregistré.";
}

loadWords();
