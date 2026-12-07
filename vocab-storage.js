const vocabKeyPrefix = "vocab:";
const captureEnabledKey = "settings:captureEnabled";

async function isCaptureEnabled() {
  const settings = await chrome.storage.local.get(captureEnabledKey);
  return settings[captureEnabledKey] !== false;
}

const reminderSettingsKey = "settings:reminder";
const reminderStateKey = "state:reminder";
const DEFAULT_REMINDER_SETTINGS = Object.freeze({
  enabled: true,
  intervalMinutes: 10,
  durationSec: 20,
  mode: "reveal",
  position: "top-right"
});
const REMINDER_INTERVALS_MINUTES = [1, 5, 10, 15, 30, 60];
const REMINDER_DURATIONS_SEC = [10, 15, 20, 30, 45, 60];
const REMINDER_MODES = ["reveal", "direct"];
const REMINDER_POSITIONS = ["top-right", "top-left", "bottom-right", "bottom-left"];

function normalizeReminderSettings(raw) {
  const source = raw && typeof raw === "object" ? raw : {};
  const interval = Number(source.intervalMinutes);
  const duration = Number(source.durationSec);
  return {
    enabled: source.enabled !== false,
    intervalMinutes: REMINDER_INTERVALS_MINUTES.includes(interval)
      ? interval
      : DEFAULT_REMINDER_SETTINGS.intervalMinutes,
    durationSec: REMINDER_DURATIONS_SEC.includes(duration)
      ? duration
      : DEFAULT_REMINDER_SETTINGS.durationSec,
    mode: REMINDER_MODES.includes(source.mode) ? source.mode : DEFAULT_REMINDER_SETTINGS.mode,
    position: REMINDER_POSITIONS.includes(source.position)
      ? source.position
      : DEFAULT_REMINDER_SETTINGS.position
  };
}

async function getReminderSettings() {
  const stored = await chrome.storage.local.get(reminderSettingsKey);
  return normalizeReminderSettings(stored[reminderSettingsKey]);
}

function saveReminderSettings(settings) {
  return chrome.storage.local.set({
    [reminderSettingsKey]: normalizeReminderSettings(settings)
  });
}

async function getReminderState() {
  const stored = await chrome.storage.local.get(reminderStateKey);
  const state = stored[reminderStateKey] && typeof stored[reminderStateKey] === "object"
    ? stored[reminderStateKey]
    : {};
  return {
    lastShownAt: Number.isFinite(Number(state.lastShownAt)) ? Number(state.lastShownAt) : 0,
    recentIds: Array.isArray(state.recentIds)
      ? state.recentIds.filter(id => typeof id === "string")
      : [],
    shownCount: Number.isFinite(Number(state.shownCount)) ? Number(state.shownCount) : 0,
    lastWordId: typeof state.lastWordId === "string" ? state.lastWordId : ""
  };
}

function saveReminderState(state) {
  return chrome.storage.local.set({ [reminderStateKey]: state });
}

const DAY_MS = 24 * 60 * 60 * 1000;
const REVIEW_INTERVALS_DAYS = [1, 3, 7, 14, 30];

function isWebLink(value) {
  if (!value || !URL.canParse(value)) return false;
  const { protocol } = new URL(value);
  return protocol === "https:" || protocol === "http:";
}

function newWord({
  word,
  translation = "",
  note = "",
  sentence = "",
  language = "Anglais",
  title = "",
  link = ""
}) {
  const now = Date.now();
  return {
    id: crypto.randomUUID(),
    createdAt: now,
    nextReviewAt: now,
    lastReviewedAt: null,
    intervalIndex: -1,
    reviewCount: 0,
    word,
    translation,
    note,
    sentence,
    language,
    title,
    link
  };
}

function isWordDue(entry, now = Date.now()) {
  return (entry.nextReviewAt ?? 0) <= now;
}

function isWordMastered(entry) {
  return (entry.intervalIndex ?? -1) >= 3;
}

function scheduleReview(entry, remembered, now = Date.now()) {
  const reviewCount = (entry.reviewCount || 0) + 1;
  if (remembered) {
    const intervalIndex = Math.min((entry.intervalIndex ?? -1) + 1, REVIEW_INTERVALS_DAYS.length - 1);
    const days = REVIEW_INTERVALS_DAYS[intervalIndex];
    return {
      ...entry,
      intervalIndex,
      reviewCount,
      lastReviewedAt: now,
      nextReviewAt: now + days * DAY_MS
    };
  }

  return {
    ...entry,
    intervalIndex: -1,
    reviewCount,
    lastReviewedAt: now,
    nextReviewAt: now + 10 * 60 * 1000
  };
}

function writeWord(entry) {
  return chrome.storage.local.set({ [vocabKeyPrefix + entry.id]: entry });
}
