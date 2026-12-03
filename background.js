importScripts("vocab-storage.js", "ai-service.js");

const vocabMenuId = "save-vocab-selection";
const badgeAlarmName = "refresh-due-badge";
let badgeRevision = 0;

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

async function saveVocabEntry({
  word,
  translation,
  note,
  sentence,
  language,
  langCode,
  title,
  link,
  autoAnalyze = false
}) {
  const cleanWord = typeof word === "string" ? word.trim() : "";
  const cleanLink = typeof link === "string" ? link.trim() : "";
  if (!cleanWord || !isWebLink(cleanLink)) return false;

  let finalTranslation = typeof translation === "string" ? translation.trim() : "";
  let finalNote = typeof note === "string" ? note.trim() : "";
  let finalSentence = typeof sentence === "string" ? sentence.trim() : "";
  let finalLanguage = language || mapLangCodeToLabel(langCode);

  if (autoAnalyze) {
    const analyzed = await analyzeSelection({
      word: cleanWord,
      sentence: finalSentence,
      langCode
    });
    if (!finalTranslation && analyzed.translation) finalTranslation = analyzed.translation;
    if (!finalNote && analyzed.note) finalNote = analyzed.note;
    if (!finalSentence && analyzed.example) finalSentence = analyzed.example;
    if (analyzed.language) finalLanguage = analyzed.language;
  }

  const entry = newWord({
    word: cleanWord,
    translation: finalTranslation,
    note: finalNote,
    sentence: finalSentence,
    language: finalLanguage,
    title: typeof title === "string" ? title.trim() : "",
    link: cleanLink
  });
  await writeWord(entry);
  return true;
}

function openAiSettingsPage() {
  return chrome.tabs.create({ url: chrome.runtime.getURL("popup.html?settings=1") });
}

async function updateCaptureMenu() {
  try {
    await chrome.contextMenus.update(vocabMenuId, { visible: await isCaptureEnabled() });
  } catch (error) {
    console.error("Impossible de mettre à jour le menu de capture.", error);
  }
}

chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.create({
    id: vocabMenuId,
    title: "Traduire et ajouter avec l’IA",
    contexts: ["selection"],
    documentUrlPatterns: ["http://*/*", "https://*/*"]
  }, () => {
    if (chrome.runtime.lastError) {
      console.error("Impossible de créer le menu contextuel.", chrome.runtime.lastError.message);
    }
    updateCaptureMenu();
  });
  chrome.alarms.create(badgeAlarmName, { periodInMinutes: 30 });
  updateBadge();
});

chrome.runtime.onStartup.addListener(() => {
  chrome.alarms.create(badgeAlarmName, { periodInMinutes: 30 });
  updateBadge();
  updateCaptureMenu();
});

chrome.alarms.onAlarm.addListener(alarm => {
  if (alarm.name === badgeAlarmName) updateBadge();
});

chrome.storage.onChanged.addListener((changes, areaName) => {
  if (areaName !== "local") return;
  if (changes[captureEnabledKey]) updateCaptureMenu();
  if (Object.keys(changes).some(key => key.startsWith(vocabKeyPrefix))) {
    updateBadge();
  }
});

chrome.contextMenus.onClicked.addListener(async (info, tab) => {
  if (info.menuItemId !== vocabMenuId) return;

  try {
    if (!await isCaptureEnabled()) return;
    await saveVocabEntry({
      word: info.selectionText,
      title: tab?.title,
      link: info.frameUrl || info.pageUrl || tab?.url,
      autoAnalyze: true
    });
  } catch (error) {
    if (error?.needsApiKey) {
      openAiSettingsPage();
    } else {
      console.error("Impossible d’analyser et enregistrer le mot sélectionné.", error);
    }
  }
});

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message?.type === "open-ai-settings") {
    openAiSettingsPage()
      .then(() => sendResponse({ ok: true }))
      .catch(() => sendResponse({ ok: false }));
    return true;
  }

  if (message?.type === "analyze-vocab") {
    analyzeSelection({
      word: message.word,
      sentence: message.sentence,
      langCode: message.langCode
    })
      .then(result => sendResponse({ ok: true, result }))
      .catch(error => {
        sendResponse({
          ok: false,
          needsApiKey: Boolean(error?.needsApiKey),
          error: error?.message || "Erreur lors de l'analyse IA."
        });
      });
    return true;
  }

  if (message?.type === "save-vocab") {
    saveVocabEntry({
      word: message.word,
      translation: message.translation,
      note: message.note,
      sentence: message.sentence,
      language: message.language,
      langCode: message.langCode,
      title: message.title || sender.tab?.title,
      link: message.link || sender.frameUrl || sender.url || sender.tab?.url,
      autoAnalyze: Boolean(message.autoAnalyze)
    })
      .then(ok => sendResponse({ ok }))
      .catch(error => {
        sendResponse({
          ok: false,
          needsApiKey: Boolean(error?.needsApiKey),
          error: error?.message || "Impossible d'enregistrer ce mot."
        });
      });
    return true;
  }
});

updateBadge();
