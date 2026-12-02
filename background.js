importScripts("vocab-storage.js");

const vocabMenuId = "save-vocab-selection";
const badgeAlarmName = "refresh-due-badge";
let badgeRevision = 0;

function mapLanguageCode(langCode) {
  const code = (langCode || "").toLowerCase().split("-")[0];
  switch (code) {
    case "en": return "Anglais";
    case "es": return "Espagnol";
    case "de": return "Allemand";
    case "fr": return "Français";
    default: return "Anglais";
  }
}

async function updateBadge() {
  const revision = ++badgeRevision;
  try {
    const entries = await chrome.storage.local.get(null);
    if (revision !== badgeRevision) return;

    const now = Date.now();
    let dueCount = 0;
    for (const [key, entry] of Object.entries(entries)) {
      if (key.startsWith(vocabKeyPrefix) && entry && isWordDue(entry, now)) {
        dueCount++;
      }
    }

    const text = dueCount === 0 ? "" : dueCount > 99 ? "99+" : String(dueCount);
    await chrome.action.setBadgeBackgroundColor({ color: "#1f883d" });
    await chrome.action.setBadgeTextColor({ color: "#ffffff" });
    await chrome.action.setBadgeText({ text });
    await chrome.action.setTitle({
      title: dueCount > 0
        ? `Carnet de vocabulaire (${dueCount} à réviser)`
        : "Carnet de vocabulaire"
    });
  } catch (error) {
    console.error("Impossible de mettre à jour le badge.", error);
  }
}

async function saveVocabEntry({ word, translation, sentence, language, title, link }) {
  const cleanWord = typeof word === "string" ? word.trim() : "";
  const cleanLink = typeof link === "string" ? link.trim() : "";
  if (!cleanWord || !isWebLink(cleanLink)) return false;

  const entry = newWord({
    word: cleanWord,
    translation: typeof translation === "string" ? translation.trim() : "",
    sentence: typeof sentence === "string" ? sentence.trim() : "",
    language: language || "Anglais",
    title: typeof title === "string" ? title.trim() : "",
    link: cleanLink
  });
  await writeWord(entry);
  return true;
}

chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.create({
    id: vocabMenuId,
    title: "Ajouter au carnet de vocabulaire",
    contexts: ["selection"],
    documentUrlPatterns: ["http://*/*", "https://*/*"]
  }, () => {
    if (chrome.runtime.lastError) {
      console.error("Impossible de créer le menu contextuel.", chrome.runtime.lastError.message);
    }
  });
  chrome.alarms.create(badgeAlarmName, { periodInMinutes: 30 });
  updateBadge();
});

chrome.runtime.onStartup.addListener(() => {
  chrome.alarms.create(badgeAlarmName, { periodInMinutes: 30 });
  updateBadge();
});

chrome.alarms.onAlarm.addListener(alarm => {
  if (alarm.name === badgeAlarmName) updateBadge();
});

chrome.storage.onChanged.addListener((changes, areaName) => {
  if (areaName !== "local") return;
  if (Object.keys(changes).some(key => key.startsWith(vocabKeyPrefix))) {
    updateBadge();
  }
});

chrome.contextMenus.onClicked.addListener(async (info, tab) => {
  if (info.menuItemId !== vocabMenuId) return;

  try {
    await saveVocabEntry({
      word: info.selectionText,
      title: tab?.title,
      link: info.frameUrl || info.pageUrl || tab?.url
    });
  } catch (error) {
    console.error("Impossible d’enregistrer le mot sélectionné.", error);
  }
});

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message?.type !== "save-vocab") return;

  saveVocabEntry({
    word: message.word,
    translation: message.translation,
    sentence: message.sentence,
    language: message.language || mapLanguageCode(message.langCode),
    title: message.title || sender.tab?.title,
    link: message.link || sender.frameUrl || sender.url || sender.tab?.url
  })
    .then(ok => sendResponse({ ok }))
    .catch(error => {
      console.error("Impossible d’enregistrer le mot sélectionné.", error);
      sendResponse({ ok: false });
    });

  return true;
});

updateBadge();
