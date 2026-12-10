importScripts("vocab-storage.js", "ai-service.js");

const vocabMenuId = "save-vocab-selection";
const badgeAlarmName = "refresh-due-badge";
const reminderAlarmName = "vocab-reminder-tick";
const reminderTickMinutes = 1;
let badgeRevision = 0;
let reminderInFlight = false;
let alarmUpdate = Promise.resolve();

async function updateBadge() {
  const revision = ++badgeRevision;
  try {
    const entries = await chrome.storage.local.get(null);
    if (revision !== badgeRevision) return;
    if (entries[captureEnabledKey] === false) {
      await chrome.action.setBadgeText({ text: "" });
      if (revision === badgeRevision) {
        await chrome.action.setTitle({ title: "Carnet de vocabulaire (en pause)" });
      }
      return;
    }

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
    if (revision !== badgeRevision) return;
    await chrome.action.setBadgeText({ text });
    if (revision !== badgeRevision) return;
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
  if (!await isCaptureEnabled()) return false;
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
  if (!await isCaptureEnabled()) return false;
  await writeWord(entry);
  return true;
}

async function openAiSettingsPage() {
  if (!await isCaptureEnabled()) throw new Error("L’extension est en pause.");
  return chrome.tabs.create({ url: chrome.runtime.getURL("popup.html?settings=1") });
}

function syncExtensionAlarms() {
  alarmUpdate = alarmUpdate.then(async () => {
    if (await isCaptureEnabled()) {
      if (!await chrome.alarms.get(badgeAlarmName)) {
        await chrome.alarms.create(badgeAlarmName, { periodInMinutes: 30 });
      }
      if (!await chrome.alarms.get(reminderAlarmName)) {
        await chrome.alarms.create(reminderAlarmName, { periodInMinutes: reminderTickMinutes });
      }
    } else {
      await Promise.all([chrome.alarms.clear(badgeAlarmName), chrome.alarms.clear(reminderAlarmName)]);
    }
  }).catch(error => console.error("Impossible de mettre à jour les minuteurs.", error));
}

async function loadAllWords() {
  const stored = await chrome.storage.local.get(null);
  return Object.entries(stored)
    .filter(([key, entry]) => key.startsWith(vocabKeyPrefix) && entry && typeof entry.word === "string" && entry.word.trim())
    .map(([, entry]) => entry);
}

function pickReminderWord(entries, recentIds) {
  if (entries.length === 0) return null;
  const withAnswer = entries.filter(entry =>
    (typeof entry.translation === "string" && entry.translation.trim()) ||
    (typeof entry.note === "string" && entry.note.trim())
  );
  const pool = withAnswer.length > 0 ? withAnswer : entries;
  const recent = new Set(recentIds);
  const fresh = pool.filter(entry => !recent.has(entry.id));
  const candidates = fresh.length > 0 ? fresh : pool;
  return candidates[Math.floor(Math.random() * candidates.length)];
}

async function getActivePageTab() {
  const tabs = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
  const [tab] = tabs;
  if (!tab || typeof tab.id !== "number" || tab.id < 0) return null;
  return tab;
}

async function deliverReminder(tabId, entry, settings) {
  try {
    const response = await chrome.tabs.sendMessage(tabId, {
      type: "show-vocab-reminder",
      reminder: {
        word: entry.word,
        translation: entry.translation || "",
        note: entry.note || "",
        sentence: entry.sentence || "",
        language: entry.language || "Autre",
        mode: settings.mode,
        position: settings.position,
        durationSec: settings.durationSec
      }
    });
    return response?.ok === true;
  } catch {
    return false;
  }
}

async function hideReminderOnActiveTab() {
  try {
    const tab = await getActivePageTab();
    if (!tab) return;
    await chrome.tabs.sendMessage(tab.id, { type: "hide-vocab-reminder" });
  } catch {
    // Aucun script de contenu dans l’onglet actif : rien à masquer.
  }
}

async function showReminderNow({ force = false } = {}) {
  if (reminderInFlight) return { ok: false, reason: "busy" };
  reminderInFlight = true;

  try {
    if (!await isCaptureEnabled()) return { ok: false, reason: "disabled" };
    const settings = await getReminderSettings();
    if (!settings.enabled && !force) return { ok: false, reason: "disabled" };

    const state = await getReminderState();
    if (!force) {
      const nextAt = state.lastShownAt + settings.intervalMinutes * 60 * 1000;
      if (Date.now() < nextAt) return { ok: false, reason: "waiting" };
    }

    const entries = await loadAllWords();
    if (entries.length === 0) return { ok: false, reason: "empty" };

    const tab = await getActivePageTab();
    if (!tab) return { ok: false, reason: "no-tab" };

    const entry = pickReminderWord(entries, state.recentIds);
    if (!entry) return { ok: false, reason: "empty" };

    if (!await isCaptureEnabled()) return { ok: false, reason: "disabled" };
    const delivered = await deliverReminder(tab.id, entry, settings);
    if (!delivered) return { ok: false, reason: "no-page" };

    const recentLimit = Math.max(1, Math.min(10, entries.length - 1));
    const recentIds = [...state.recentIds.filter(id => id !== entry.id), entry.id].slice(-recentLimit);
    await saveReminderState({
      lastShownAt: Date.now(),
      recentIds,
      shownCount: state.shownCount + 1,
      lastWordId: entry.id
    });

    return { ok: true, word: entry.word, translation: entry.translation || "" };
  } catch (error) {
    console.error("Impossible d’afficher un rappel de vocabulaire.", error);
    return { ok: false, reason: "error" };
  } finally {
    reminderInFlight = false;
  }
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
    visible: false,
    contexts: ["selection"],
    documentUrlPatterns: ["http://*/*", "https://*/*"]
  }, () => {
    if (chrome.runtime.lastError) {
      console.error("Impossible de créer le menu contextuel.", chrome.runtime.lastError.message);
    }
    updateCaptureMenu();
  });
  syncExtensionAlarms();
  updateBadge();
});

chrome.runtime.onStartup.addListener(() => {
  syncExtensionAlarms();
  updateBadge();
  updateCaptureMenu();
});

chrome.alarms.onAlarm.addListener(alarm => {
  if (alarm.name === badgeAlarmName) {
    updateBadge();
  } else if (alarm.name === reminderAlarmName) {
    showReminderNow();
  }
});

chrome.storage.onChanged.addListener((changes, areaName) => {
  if (areaName !== "local") return;
  if (changes[captureEnabledKey]) {
    if (changes[captureEnabledKey].newValue === false) cancelAiRequests();
    updateCaptureMenu();
    syncExtensionAlarms();
    updateBadge();
  }
  if (changes[reminderSettingsKey] && changes[reminderSettingsKey].newValue?.enabled === false) {
    hideReminderOnActiveTab();
  }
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
      await openAiSettingsPage().catch(() => {});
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

  if (message?.type === "show-reminder-now") {
    showReminderNow({ force: Boolean(message.force) })
      .then(result => sendResponse(result))
      .catch(() => sendResponse({ ok: false, reason: "error" }));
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

syncExtensionAlarms();
updateBadge();
