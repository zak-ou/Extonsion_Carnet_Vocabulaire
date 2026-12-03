const vocabKeyPrefix = "vocab:";
const captureEnabledKey = "settings:captureEnabled";

async function isCaptureEnabled() {
  const settings = await chrome.storage.local.get(captureEnabledKey);
  return settings[captureEnabledKey] !== false;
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
