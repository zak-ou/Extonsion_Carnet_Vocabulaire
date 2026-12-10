const AI_SETTINGS_KEY = "settings:ai";
const DEFAULT_AI_SETTINGS = {
  provider: "gemini",
  targetLang: "fr",
  apiKey: "",
  model: ""
};

const PROVIDER_DEFAULTS = {
  gemini: {
    label: "Gemini",
    defaultModel: "gemini-3.5-flash-lite",
    keyUrl: "https://aistudio.google.com/apikey"
  },
  vertex: {
    label: "Vertex AI Express",
    defaultModel: "gemini-2.5-flash",
    keyUrl: "https://console.cloud.google.com/vertex-ai/express-mode"
  },
  groq: {
    label: "Groq",
    defaultModel: "llama-3.3-70b-versatile",
    keyUrl: "https://console.groq.com/keys"
  },
  openrouter: {
    label: "OpenRouter",
    defaultModel: "meta-llama/llama-3.3-70b-instruct:free",
    keyUrl: "https://openrouter.ai/keys"
  }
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

async function getAiSettings() {
  const stored = await chrome.storage.local.get(AI_SETTINGS_KEY);
  const raw = stored[AI_SETTINGS_KEY] || {};
  const provider = PROVIDER_DEFAULTS[raw.provider] ? raw.provider : "gemini";
  return { ...DEFAULT_AI_SETTINGS, ...raw, provider };
}

function saveAiSettings(settings) {
  const provider = PROVIDER_DEFAULTS[settings.provider] ? settings.provider : "gemini";
  return chrome.storage.local.set({
    [AI_SETTINGS_KEY]: {
      provider,
      targetLang: TARGET_LANG_NAMES[settings.targetLang] ? settings.targetLang : "fr",
      apiKey: typeof settings.apiKey === "string" ? settings.apiKey.trim() : "",
      model: typeof settings.model === "string" ? settings.model.trim() : ""
    }
  });
}

let aiRequests = new AbortController();

function cancelAiRequests() {
  aiRequests.abort();
  aiRequests = new AbortController();
}

async function fetchJsonWithTimeout(url, options = {}, timeoutMs = 15000) {
  const signal = AbortSignal.any([aiRequests.signal, AbortSignal.timeout(timeoutMs)]);
  if (!await isCaptureEnabled()) throw new Error("L’extension est en pause.");
  const response = await fetch(url, {
    ...options,
    signal
  });
  const text = await response.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = null;
  }
  if (!response.ok) {
    const apiMessage = data?.error?.message || data?.message || `HTTP ${response.status}`;
    const err = new Error(apiMessage);
    err.status = response.status;
    throw err;
  }
  return data;
}

function buildLlmPrompt({ word, sentence, langCode }, targetLang) {
  const targetName = TARGET_LANG_NAMES[targetLang] || "français";
  return [
    `Tu es un assistant linguistique expert pour l'apprentissage du vocabulaire en contexte.`,
    `Analyse le mot ou l'expression : "${word}"`,
    sentence ? `Phrase de contexte : "${sentence}"` : "",
    langCode ? `Indice de langue de la page : ${langCode}` : "",
    `Réponds uniquement en JSON valide avec exactement ces 6 clés :`,
    `- "translation": traduction naturelle et précise en ${targetName} adaptée au contexte.`,
    `- "language": langue du mot d'origine, exactement une parmi "Anglais", "Espagnol", "Allemand", "Français", "Autre".`,
    `- "partOfSpeech": nature grammaticale courte en ${targetName} (ex: "nom", "verbe", "adjectif", "expression").`,
    `- "explanation": explication claire et concise du sens/nuance en ${targetName} (max 160 caractères).`,
    `- "synonyms": tableau de 0 à 3 synonymes courts dans la langue d'origine.`,
    `- "example": une phrase d'exemple courte et naturelle dans la langue d'origine utilisant ce mot.`
  ].filter(Boolean).join("\n");
}

function extractJsonObject(rawText) {
  const trimmed = (rawText || "").trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : trimmed;
  return JSON.parse(candidate);
}

function formatRichNote(parsed) {
  const pos = typeof parsed?.partOfSpeech === "string" ? parsed.partOfSpeech.trim() : "";
  const explanation = typeof parsed?.explanation === "string" ? parsed.explanation.trim() : "";
  const synonyms = Array.isArray(parsed?.synonyms)
    ? parsed.synonyms.map(s => String(s).trim()).filter(Boolean).slice(0, 3)
    : [];

  const parts = [];
  if (pos && explanation) parts.push(`[${pos}] ${explanation}`);
  else if (explanation) parts.push(explanation);
  else if (pos) parts.push(`[${pos}]`);

  if (synonyms.length > 0) parts.push(`Syn. : ${synonyms.join(", ")}`);
  return parts.join(" · ");
}

function normalizeLlmResult(parsed, fallbackLangCode, providerLabel, model) {
  const language = ALLOWED_LANGUAGES.has(parsed?.language)
    ? parsed.language
    : mapLangCodeToLabel(fallbackLangCode);
  return {
    translation: typeof parsed?.translation === "string" ? parsed.translation.trim() : "",
    note: formatRichNote(parsed),
    example: typeof parsed?.example === "string" ? parsed.example.trim() : "",
    language,
    providerLabel: `${providerLabel} · ${model}`
  };
}

async function analyzeWithGemini(payload, settings) {
  const provider = PROVIDER_DEFAULTS[settings.provider];
  const model = settings.model || provider.defaultModel;
  const url = settings.provider === "vertex"
    ? `https://aiplatform.googleapis.com/v1/publishers/google/models/${encodeURIComponent(model)}:generateContent`
    : `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
  const data = await fetchJsonWithTimeout(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-goog-api-key": settings.apiKey
    },
    body: JSON.stringify({
      contents: [{ parts: [{ text: buildLlmPrompt(payload, settings.targetLang) }] }],
      generationConfig: {
        temperature: 0.2,
        responseMimeType: "application/json"
      }
    })
  }).catch(error => {
    if (!error.status) throw error;
    const detail = error.message.replaceAll(settings.apiKey, "[clé masquée]");
    error.message = `${provider.label} (HTTP ${error.status}) : ${detail}`;
    error.needsApiKey = error.status === 401 || error.status === 403 ||
      (error.status === 400 && /API key.*not valid/i.test(detail));
    throw error;
  });

  const rawText = data?.candidates?.[0]?.content?.parts
    ?.filter(part => !part.thought).map(part => part.text || "").join("");
  if (!rawText?.trim()) throw new Error(`${provider.label} n’a renvoyé aucune traduction.`);
  const parsed = extractJsonObject(rawText);
  const result = normalizeLlmResult(parsed, payload.langCode, provider.label, model);
  if (!result.translation) throw new Error(`${provider.label} n’a renvoyé aucune traduction.`);
  return result;
}

async function analyzeWithOpenAiCompatible(endpoint, extraHeaders, providerKey, payload, settings) {
  const info = PROVIDER_DEFAULTS[providerKey];
  const model = settings.model || info.defaultModel;
  const data = await fetchJsonWithTimeout(endpoint, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${settings.apiKey}`,
      ...extraHeaders
    },
    body: JSON.stringify({
      model,
      temperature: 0.2,
      response_format: { type: "json_object" },
      messages: [{ role: "user", content: buildLlmPrompt(payload, settings.targetLang) }]
    })
  });

  const rawText = data?.choices?.[0]?.message?.content || "";
  const parsed = extractJsonObject(rawText);
  return normalizeLlmResult(parsed, payload.langCode, info.label, model);
}

async function analyzeSelection({ word, sentence = "", langCode = "" }) {
  const cleanWord = typeof word === "string" ? word.trim() : "";
  if (!cleanWord) {
    const err = new Error("Sélectionne un mot ou une expression à analyser.");
    throw err;
  }

  const settings = await getAiSettings();
  if (!settings.apiKey) {
    const err = new Error("Clé API IA manquante. Ajoute ta clé gratuite dans les réglages IA.");
    err.needsApiKey = true;
    throw err;
  }

  const payload = { word: cleanWord, sentence: sentence.trim(), langCode };

  if (settings.provider === "gemini" || settings.provider === "vertex") {
    return analyzeWithGemini(payload, settings);
  }
  if (settings.provider === "groq") {
    return analyzeWithOpenAiCompatible(
      "https://api.groq.com/openai/v1/chat/completions",
      {},
      "groq",
      payload,
      settings
    );
  }
  if (settings.provider === "openrouter") {
    return analyzeWithOpenAiCompatible(
      "https://openrouter.ai/api/v1/chat/completions",
      { "X-Title": "Carnet de vocabulaire" },
      "openrouter",
      payload,
      settings
    );
  }

  const err = new Error("Fournisseur IA non reconnu.");
  err.needsApiKey = true;
  throw err;
}
