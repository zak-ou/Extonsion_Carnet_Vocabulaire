const AI_SETTINGS_KEY = "settings:ai";
const DEFAULT_AI_SETTINGS = {
  provider: "free",
  targetLang: "fr",
  apiKey: "",
  model: ""
};

const LANGUAGE_LABELS = {
  en: "Anglais",
  es: "Espagnol",
  de: "Allemand",
  fr: "Français"
};

const TARGET_LANG_NAMES = {
  fr: "français",
  en: "anglais",
  es: "espagnol",
  de: "allemand",
  ar: "arabe"
};

const ALLOWED_LANGUAGES = new Set(["Anglais", "Espagnol", "Allemand", "Français", "Autre"]);

function mapLangCodeToLabel(langCode) {
  const code = (langCode || "").toLowerCase().split("-")[0];
  return LANGUAGE_LABELS[code] || "Anglais";
}

function normalizeSourceCode(langCode, targetLang) {
  const code = (langCode || "").toLowerCase().split("-")[0];
  if (code && code !== targetLang && /^[a-z]{2}$/.test(code)) {
    return code;
  }
  return targetLang === "en" ? "fr" : "en";
}

async function getAiSettings() {
  const stored = await chrome.storage.local.get(AI_SETTINGS_KEY);
  return { ...DEFAULT_AI_SETTINGS, ...(stored[AI_SETTINGS_KEY] || {}) };
}

function saveAiSettings(settings) {
  return chrome.storage.local.set({
    [AI_SETTINGS_KEY]: {
      provider: ["free", "gemini", "groq"].includes(settings.provider) ? settings.provider : "free",
      targetLang: TARGET_LANG_NAMES[settings.targetLang] ? settings.targetLang : "fr",
      apiKey: typeof settings.apiKey === "string" ? settings.apiKey.trim() : "",
      model: typeof settings.model === "string" ? settings.model.trim() : ""
    }
  });
}

async function fetchJsonWithTimeout(url, options = {}, timeoutMs = 8000) {
  const response = await fetch(url, {
    ...options,
    signal: AbortSignal.timeout(timeoutMs)
  });
  if (!response.ok) {
    throw new Error(`HTTP ${response.status}`);
  }
  return response.json();
}

async function fetchMyMemoryTranslation(text, sourceCode, targetLang) {
  const url = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(text)}&langpair=${encodeURIComponent(`${sourceCode}|${targetLang}`)}`;
  const data = await fetchJsonWithTimeout(url);
  if (Number(data?.responseStatus) !== 200) return "";
  const translated = data?.responseData?.translatedText?.trim() || "";
  if (!translated || translated.toUpperCase().includes("MYMEMORY WARNING")) return "";
  return translated;
}

async function fetchDictionaryEntry(word, sourceCode) {
  const clean = word.trim();
  if (!clean || /\s/.test(clean) || !["en", "es", "de", "fr"].includes(sourceCode)) {
    return null;
  }
  const url = `https://api.dictionaryapi.dev/api/v2/entries/${sourceCode}/${encodeURIComponent(clean)}`;
  const data = await fetchJsonWithTimeout(url);
  const first = Array.isArray(data) ? data[0] : null;
  if (!first) return null;

  const phonetic = first.phonetic || first.phonetics?.find(p => p?.text)?.text || "";
  const meaning = first.meanings?.[0];
  const def = meaning?.definitions?.[0];
  const parts = [];
  if (meaning?.partOfSpeech) parts.push(meaning.partOfSpeech);
  if (phonetic) parts.push(phonetic);

  const prefix = parts.length ? `[${parts.join(" · ")}] ` : "";
  const note = def?.definition ? `${prefix}${def.definition}` : "";
  const example = def?.example || "";
  return { note, example };
}

async function analyzeWithFreeApis({ word, langCode }, targetLang) {
  const sourceCode = normalizeSourceCode(langCode, targetLang);
  const [translationResult, dictResult] = await Promise.allSettled([
    fetchMyMemoryTranslation(word, sourceCode, targetLang),
    fetchDictionaryEntry(word, sourceCode)
  ]);

  const translation = translationResult.status === "fulfilled" ? translationResult.value : "";
  const dict = dictResult.status === "fulfilled" ? dictResult.value : null;

  return {
    translation,
    note: dict?.note || "",
    example: dict?.example || "",
    language: mapLangCodeToLabel(sourceCode),
    providerLabel: "API gratuite",
    warning: !translation && !dict?.note ? "Aucune réponse reçue des APIs gratuites." : ""
  };
}

function buildLlmPrompt({ word, sentence, langCode }, targetLang) {
  const targetName = TARGET_LANG_NAMES[targetLang] || "français";
  return [
    `Tu es un assistant de vocabulaire.`,
    `Analyse le mot ou l'expression "${word}"`,
    sentence ? `dans la phrase de contexte : "${sentence}"` : "",
    langCode ? `(langue de la page : ${langCode})` : "",
    `Réponds uniquement en JSON valide avec exactement ces 3 clés :`,
    `- "translation": traduction concise et naturelle en ${targetName} adaptée au contexte.`,
    `- "language": une valeur parmi "Anglais", "Espagnol", "Allemand", "Français", "Autre".`,
    `- "note": nature grammaticale et brève explication en ${targetName} (max 160 caractères).`
  ].filter(Boolean).join("\n");
}

function normalizeLlmResult(parsed, fallbackLangCode, providerLabel) {
  const language = ALLOWED_LANGUAGES.has(parsed?.language)
    ? parsed.language
    : mapLangCodeToLabel(fallbackLangCode);
  return {
    translation: typeof parsed?.translation === "string" ? parsed.translation.trim() : "",
    note: typeof parsed?.note === "string" ? parsed.note.trim() : "",
    example: "",
    language,
    providerLabel,
    warning: ""
  };
}

async function analyzeWithGemini(payload, settings) {
  const model = settings.model || "gemini-2.5-flash";
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(settings.apiKey)}`;
  const data = await fetchJsonWithTimeout(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      contents: [{ parts: [{ text: buildLlmPrompt(payload, settings.targetLang) }] }],
      generationConfig: {
        temperature: 0.2,
        responseMimeType: "application/json"
      }
    })
  }, 12000);

  const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text || "";
  const parsed = JSON.parse(rawText);
  return normalizeLlmResult(parsed, payload.langCode, "Gemini");
}

async function analyzeWithGroq(payload, settings) {
  const model = settings.model || "llama-3.1-8b-instant";
  const data = await fetchJsonWithTimeout("https://api.groq.com/openai/v1/chat/completions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${settings.apiKey}`
    },
    body: JSON.stringify({
      model,
      temperature: 0.2,
      response_format: { type: "json_object" },
      messages: [{ role: "user", content: buildLlmPrompt(payload, settings.targetLang) }]
    })
  }, 12000);

  const rawText = data?.choices?.[0]?.message?.content || "";
  const parsed = JSON.parse(rawText);
  return normalizeLlmResult(parsed, payload.langCode, "Groq");
}

async function analyzeSelection({ word, sentence = "", langCode = "" }) {
  const cleanWord = typeof word === "string" ? word.trim() : "";
  if (!cleanWord) {
    return { translation: "", note: "", example: "", language: "Anglais", providerLabel: "", warning: "" };
  }

  const settings = await getAiSettings();
  const payload = { word: cleanWord, sentence: sentence.trim(), langCode };

  if (settings.provider === "gemini" && settings.apiKey) {
    try {
      return await analyzeWithGemini(payload, settings);
    } catch {
      const fallback = await analyzeWithFreeApis(payload, settings.targetLang);
      return { ...fallback, warning: "Gemini indisponible : bascule sur API gratuite." };
    }
  }

  if (settings.provider === "groq" && settings.apiKey) {
    try {
      return await analyzeWithGroq(payload, settings);
    } catch {
      const fallback = await analyzeWithFreeApis(payload, settings.targetLang);
      return { ...fallback, warning: "Groq indisponible : bascule sur API gratuite." };
    }
  }

  return analyzeWithFreeApis(payload, settings.targetLang);
}
