(() => {
  if (window.__vocabContextLoaded) return;
  window.__vocabContextLoaded = true;

  const HOST_ID = "vocab-context-selection-host";
  const BLOCK_SELECTOR = "p, li, blockquote, td, th, dd, dt, h1, h2, h3, h4, h5, h6, figcaption, pre, article, section, div";
  let host = null;
  let container = null;
  let compactBar = null;
  let analyzeButton = null;
  let analyzeLabel = null;
  let directButton = null;
  let directLabel = null;
  let previewCard = null;
  let previewWord = null;
  let previewBadge = null;
  let previewError = null;
  let setupButton = null;
  let previewLang = null;
  let previewTranslation = null;
  let previewNote = null;
  let previewSentence = null;
  let previewSaveButton = null;
  let currentCapture = null;
  let isBusy = false;
  let isPreviewOpen = false;
  let showTimer = null;
  let hideTimer = null;
  let captureEnabled;

  const reminderPositions = ["top-right", "top-left", "bottom-right", "bottom-left"];
  let reminderHost = null;
  let reminderWrap = null;
  let reminderCard = null;
  let reminderLang = null;
  let reminderWord = null;
  let reminderSentence = null;
  let reminderPending = null;
  let reminderAnswer = null;
  let reminderTranslation = null;
  let reminderNote = null;
  let reminderProgress = null;
  let reminderRevealTimer = null;
  let reminderHideTimer = null;
  let reminderRevision = 0;

  chrome.storage.onChanged.addListener((changes, areaName) => {
    if (areaName !== "local" || !changes[captureEnabledKey]) return;
    captureEnabled = changes[captureEnabledKey].newValue !== false;
    if (!captureEnabled) {
      hideUI();
      hideReminder();
    }
  });

  isCaptureEnabled().then(enabled => {
    if (captureEnabled === undefined) captureEnabled = enabled;
  }).catch(console.error);

  chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (message?.type === "show-vocab-reminder") {
      let shown = false;
      try {
        shown = showReminder(message.reminder);
      } catch (error) {
        console.error("Impossible d’afficher le rappel de vocabulaire.", error);
      }
      sendResponse({ ok: shown });
      return false;
    }

    if (message?.type === "hide-vocab-reminder") {
      hideReminder();
      sendResponse({ ok: true });
      return false;
    }
  });

  function ensureUI() {
    if (host) return;

    host = document.createElement("div");
    host.id = HOST_ID;
    host.style.cssText = "all: initial; position: fixed; top: 0; left: 0; z-index: 2147483647; pointer-events: none;";

    const shadow = host.attachShadow({ mode: "closed" });
    const style = document.createElement("style");
    style.textContent = `
      :host { all: initial; }
      * { box-sizing: border-box; }
      .wrap {
        position: fixed;
        top: 0;
        left: 0;
        font: 500 12.5px/18px -apple-system, BlinkMacSystemFont, "Segoe UI", "Noto Sans", Helvetica, Arial, sans-serif;
        color: #1f2328;
        pointer-events: auto;
        opacity: 0;
        transform: translateY(4px) scale(0.98);
        transition: opacity 100ms ease, transform 100ms ease;
      }
      .wrap.visible {
        opacity: 1;
        transform: translateY(0) scale(1);
      }
      .bar {
        display: inline-flex;
        align-items: center;
        gap: 4px;
        padding: 4px;
        border: 1px solid #d1d9e0;
        border-radius: 8px;
        background: #ffffff;
        box-shadow: 0 8px 24px rgba(140, 149, 159, 0.25), 0 1px 0 rgba(31, 35, 40, 0.06);
        user-select: none;
      }
      .preview {
        width: 326px;
        display: flex;
        flex-direction: column;
        gap: 8px;
        padding: 12px;
        border: 1px solid #d1d9e0;
        border-radius: 10px;
        background: #ffffff;
        box-shadow: 0 10px 28px rgba(140, 149, 159, 0.3), 0 1px 0 rgba(31, 35, 40, 0.06);
      }
      .bar[hidden],
      .preview[hidden],
      .error-box[hidden],
      .sentence-box[hidden],
      .btn-setup[hidden] {
        display: none;
      }
      .preview-head {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 6px;
        padding-bottom: 6px;
        border-bottom: 1px solid rgba(209, 217, 224, 0.7);
      }
      .preview-title-wrap {
        display: flex;
        align-items: center;
        gap: 6px;
        min-width: 0;
      }
      .preview-word {
        margin: 0;
        font-size: 13.5px;
        font-weight: 600;
        color: #1f2328;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      .provider-badge {
        flex-shrink: 0;
        padding: 0 6px;
        border: 1px solid rgba(84, 174, 255, 0.4);
        border-radius: 2em;
        background: #ddf4ff;
        color: #0969da;
        font-size: 10.5px;
        font-weight: 600;
        line-height: 16px;
      }
      .btn-close {
        padding: 1px 6px;
        border: 1px solid transparent;
        border-radius: 6px;
        background: transparent;
        color: #59636e;
        font-size: 14px;
        line-height: 18px;
        cursor: pointer;
      }
      .btn-close:hover {
        background: #eff2f5;
        color: #1f2328;
      }
      .error-box {
        margin: 0;
        padding: 6px 8px;
        border: 1px solid rgba(255, 129, 130, 0.4);
        border-radius: 6px;
        background: #ffebe9;
        color: #cf222e;
        font-size: 11.5px;
        line-height: 1.4;
        overflow-wrap: anywhere;
      }
      .row {
        display: grid;
        grid-template-columns: 92px minmax(0, 1fr);
        gap: 6px;
      }
      .field {
        display: flex;
        flex-direction: column;
        gap: 3px;
        min-width: 0;
      }
      label {
        font-size: 11px;
        font-weight: 600;
        color: #59636e;
      }
      input,
      select,
      textarea {
        width: 100%;
        padding: 4px 8px;
        border: 1px solid #d1d9e0;
        border-radius: 6px;
        background: #ffffff;
        color: #1f2328;
        font: 400 12.5px/18px inherit;
        outline: none;
      }
      textarea {
        resize: vertical;
        min-height: 50px;
      }
      input:focus,
      select:focus,
      textarea:focus {
        border-color: #0969da;
        box-shadow: inset 0 0 0 1px #0969da;
      }
      .sentence-box {
        margin: 0;
        padding: 5px 8px;
        border-left: 3px solid #d1d9e0;
        border-radius: 0 6px 6px 0;
        background: #f6f8fa;
        color: #59636e;
        font-size: 11.5px;
        line-height: 1.4;
        max-height: 54px;
        overflow: hidden;
      }
      .actions {
        display: flex;
        justify-content: flex-end;
        gap: 6px;
        padding-top: 2px;
      }
      .btn {
        display: inline-flex;
        align-items: center;
        gap: 5px;
        padding: 4px 10px;
        border: 1px solid #d1d9e0;
        border-radius: 6px;
        background: #f6f8fa;
        color: #1f2328;
        font: 500 12px/18px inherit;
        cursor: pointer;
        transition: background-color 80ms ease;
      }
      .btn:hover:not(:disabled) {
        background: #eff2f5;
      }
      .btn-primary {
        border-color: rgba(31, 35, 40, 0.15);
        background: #1f883d;
        color: #ffffff;
        font-weight: 600;
      }
      .btn-primary:hover:not(:disabled) {
        background: #1a7f37;
      }
      .btn-primary.saved {
        background: #1a7f37;
      }
      .btn-primary.error {
        background: #cf222e;
      }
      .btn-setup {
        border-color: rgba(84, 174, 255, 0.4);
        background: #ddf4ff;
        color: #0969da;
        font-weight: 600;
      }
      .btn-setup:hover {
        background: #cfe8fa;
      }
      .btn:disabled {
        opacity: 0.7;
        cursor: default;
      }
      @media (prefers-color-scheme: dark) {
        .wrap { color: #e6edf3; }
        .bar,
        .preview {
          border-color: #30363d;
          background: #161b22;
          box-shadow: 0 10px 28px #010409, 0 1px 3px rgba(0, 0, 0, 0.45);
        }
        .preview-head {
          border-bottom-color: rgba(48, 54, 61, 0.8);
        }
        .preview-word { color: #e6edf3; }
        .provider-badge,
        .btn-setup {
          border-color: rgba(56, 139, 253, 0.4);
          background: rgba(56, 139, 253, 0.15);
          color: #58a6ff;
        }
        .btn-setup:hover {
          background: rgba(56, 139, 253, 0.25);
        }
        .btn-close { color: #8b949e; }
        .btn-close:hover { background: #21262d; color: #e6edf3; }
        .error-box {
          border-color: rgba(248, 81, 73, 0.4);
          background: rgba(248, 81, 73, 0.15);
          color: #ff7b72;
        }
        label { color: #8b949e; }
        input,
        select,
        textarea {
          border-color: #30363d;
          background: #0d1117;
          color: #e6edf3;
        }
        input:focus,
        select:focus,
        textarea:focus {
          border-color: #4493f8;
          box-shadow: inset 0 0 0 1px #4493f8;
        }
        .sentence-box {
          border-left-color: #30363d;
          background: #0d1117;
          color: #8b949e;
        }
        .btn {
          border-color: #30363d;
          background: #21262d;
          color: #e6edf3;
        }
        .btn:hover:not(:disabled) {
          background: #30363d;
        }
        .btn-primary {
          border-color: rgba(240, 246, 252, 0.15);
          background: #238636;
          color: #ffffff;
        }
        .btn-primary:hover:not(:disabled),
        .btn-primary.saved {
          background: #2ea043;
        }
        .btn-primary.error {
          background: #da3633;
        }
      }
    `;

    container = document.createElement("div");
    container.className = "wrap";

    compactBar = document.createElement("div");
    compactBar.className = "bar";

    analyzeButton = document.createElement("button");
    analyzeButton.type = "button";
    analyzeButton.className = "btn btn-primary";
    analyzeLabel = document.createElement("span");
    analyzeLabel.textContent = "✨ Traduire (IA)";
    analyzeButton.append(analyzeLabel);

    directButton = document.createElement("button");
    directButton.type = "button";
    directButton.className = "btn";
    directButton.title = "Traduire avec l'IA et enregistrer directement";
    directLabel = document.createElement("span");
    directLabel.textContent = "+ Direct (IA)";
    directButton.append(directLabel);

    compactBar.append(analyzeButton, directButton);

    previewCard = document.createElement("div");
    previewCard.className = "preview";
    previewCard.hidden = true;

    const head = document.createElement("div");
    head.className = "preview-head";
    const titleWrap = document.createElement("div");
    titleWrap.className = "preview-title-wrap";
    previewWord = document.createElement("h3");
    previewWord.className = "preview-word";
    previewBadge = document.createElement("span");
    previewBadge.className = "provider-badge";
    titleWrap.append(previewWord, previewBadge);

    const closeButton = document.createElement("button");
    closeButton.type = "button";
    closeButton.className = "btn-close";
    closeButton.setAttribute("aria-label", "Fermer");
    closeButton.textContent = "×";
    closeButton.addEventListener("click", hideUI);
    head.append(titleWrap, closeButton);

    previewError = document.createElement("p");
    previewError.className = "error-box";
    previewError.hidden = true;

    setupButton = document.createElement("button");
    setupButton.type = "button";
    setupButton.className = "btn btn-setup";
    setupButton.textContent = "Configurer ma clé API IA gratuite";
    setupButton.hidden = true;
    setupButton.addEventListener("click", () => {
      chrome.runtime.sendMessage({ type: "open-ai-settings" }).catch(() => {});
      hideUI();
    });

    const row = document.createElement("div");
    row.className = "row";

    const langField = document.createElement("div");
    langField.className = "field";
    const langLabel = document.createElement("label");
    langLabel.textContent = "Langue";
    previewLang = document.createElement("select");
    for (const lang of ["Anglais", "Espagnol", "Allemand", "Français", "Autre"]) {
      const opt = document.createElement("option");
      opt.textContent = lang;
      previewLang.append(opt);
    }
    langField.append(langLabel, previewLang);

    const transField = document.createElement("div");
    transField.className = "field";
    const transLabel = document.createElement("label");
    transLabel.textContent = "Traduction IA";
    previewTranslation = document.createElement("input");
    previewTranslation.type = "text";
    previewTranslation.placeholder = "Traduction…";
    transField.append(transLabel, previewTranslation);
    row.append(langField, transField);

    const noteField = document.createElement("div");
    noteField.className = "field";
    const noteLabel = document.createElement("label");
    noteLabel.textContent = "Explication & Synonymes";
    previewNote = document.createElement("textarea");
    previewNote.rows = 2;
    previewNote.placeholder = "Nature, explication en contexte, synonymes…";
    noteField.append(noteLabel, previewNote);

    previewSentence = document.createElement("p");
    previewSentence.className = "sentence-box";
    previewSentence.hidden = true;

    const actions = document.createElement("div");
    actions.className = "actions";
    const cancelButton = document.createElement("button");
    cancelButton.type = "button";
    cancelButton.className = "btn";
    cancelButton.textContent = "Annuler";
    cancelButton.addEventListener("click", hideUI);

    previewSaveButton = document.createElement("button");
    previewSaveButton.type = "button";
    previewSaveButton.className = "btn btn-primary";
    previewSaveButton.textContent = "Enregistrer";
    previewSaveButton.addEventListener("click", handlePreviewSave);
    actions.append(cancelButton, previewSaveButton);

    previewCard.append(head, previewError, setupButton, row, noteField, previewSentence, actions);

    const keepSelection = event => {
      event.preventDefault();
      event.stopPropagation();
    };
    analyzeButton.addEventListener("pointerdown", keepSelection);
    analyzeButton.addEventListener("mousedown", keepSelection);
    analyzeButton.addEventListener("click", handleAnalyzeClick);

    directButton.addEventListener("pointerdown", keepSelection);
    directButton.addEventListener("mousedown", keepSelection);
    directButton.addEventListener("click", handleDirectSaveClick);

    previewTranslation.addEventListener("keydown", event => {
      if (event.key === "Enter") {
        event.preventDefault();
        handlePreviewSave();
      } else if (event.key === "Escape") {
        event.preventDefault();
        hideUI();
      }
    });

    container.append(compactBar, previewCard);
    shadow.append(style, container);
    (document.body || document.documentElement).appendChild(host);
  }

  function clearTimers() {
    if (hideTimer) {
      clearTimeout(hideTimer);
      hideTimer = null;
    }
    if (showTimer) {
      clearTimeout(showTimer);
      showTimer = null;
    }
  }

  function hideUI() {
    clearTimers();
    if (!host || !container) return;
    container.classList.remove("visible");
    compactBar.hidden = false;
    previewCard.hidden = true;
    analyzeButton.hidden = false;
    analyzeButton.disabled = false;
    analyzeButton.classList.remove("saved", "error");
    analyzeLabel.textContent = "✨ Traduire (IA)";
    directButton.disabled = false;
    directButton.classList.remove("btn-primary", "saved", "error");
    directLabel.textContent = "+ Direct (IA)";
    previewSaveButton.disabled = false;
    previewSaveButton.classList.remove("saved", "error");
    previewSaveButton.textContent = "Enregistrer";
    previewError.hidden = true;
    setupButton.hidden = true;
    host.style.display = "none";
    isBusy = false;
    isPreviewOpen = false;
    currentCapture = null;
  }

  function isEditableTarget(node) {
    const el = node?.nodeType === Node.TEXT_NODE ? node.parentElement : node;
    if (!el || typeof el.closest !== "function") return false;
    return Boolean(el.closest("input, textarea, select"));
  }

  function extractSurroundingSentence(range, selectedText) {
    try {
      const startEl = range.startContainer.nodeType === Node.TEXT_NODE
        ? range.startContainer.parentElement
        : range.startContainer;
      const block = startEl?.closest?.(BLOCK_SELECTOR) || startEl;
      if (!block) return selectedText;

      const preRange = document.createRange();
      preRange.selectNodeContents(block);
      preRange.setEnd(range.startContainer, range.startOffset);

      const postRange = document.createRange();
      postRange.selectNodeContents(block);
      postRange.setStart(range.endContainer, range.endOffset);

      const before = preRange.toString().replace(/\s+/g, " ");
      const after = postRange.toString().replace(/\s+/g, " ");

      const beforeMatch = before.match(/(?:^|[.!?…\n]\s+)([^.!?…\n]*)$/);
      const sentenceStart = beforeMatch ? beforeMatch[1] : before.slice(-120);

      const afterMatch = after.match(/^([^.!?…\n]*[.!?…]?)/);
      const sentenceEnd = afterMatch ? afterMatch[1] : after.slice(0, 120);

      const combined = `${sentenceStart}${selectedText}${sentenceEnd}`.replace(/\s+/g, " ").trim();
      return combined.length > 320 ? `${combined.slice(0, 317)}…` : combined;
    } catch {
      return selectedText;
    }
  }

  function getSelectionRect(selection) {
    if (!selection.rangeCount) return null;
    const range = selection.getRangeAt(0);
    const rect = range.getBoundingClientRect();
    if (rect.width > 0 || rect.height > 0) return rect;
    const rects = range.getClientRects();
    return rects.length > 0 ? rects[0] : null;
  }

  function positionPopover() {
    if (!container || !currentCapture?.rect) return;
    const { rect } = currentCapture;
    const margin = 8;
    const width = container.offsetWidth || 220;
    const height = container.offsetHeight || 36;

    let left = rect.left + rect.width / 2 - width / 2;
    left = Math.max(margin, Math.min(left, window.innerWidth - width - margin));

    let top = rect.top - height - margin;
    if (top < margin) top = rect.bottom + margin;
    top = Math.max(margin, Math.min(top, window.innerHeight - height - margin));

    container.style.left = `${Math.round(left)}px`;
    container.style.top = `${Math.round(top)}px`;
  }

  function showBarForSelection() {
    if (!captureEnabled || isBusy || isPreviewOpen) return;

    const selection = window.getSelection();
    if (!selection || selection.isCollapsed) {
      hideUI();
      return;
    }

    const word = selection.toString().replace(/\s+/g, " ").trim();
    if (!word || word.length > 160) {
      hideUI();
      return;
    }

    if (isEditableTarget(selection.anchorNode) || isEditableTarget(selection.focusNode)) {
      hideUI();
      return;
    }

    const range = selection.getRangeAt(0);
    const rect = getSelectionRect(selection);
    if (!rect || (rect.width === 0 && rect.height === 0)) {
      hideUI();
      return;
    }

    ensureUI();
    clearTimers();

    const sentence = extractSurroundingSentence(range, word);
    currentCapture = {
      word,
      sentence: sentence === word ? "" : sentence,
      langCode: document.documentElement.lang || "",
      rect
    };

    compactBar.hidden = false;
    previewCard.hidden = true;
    analyzeButton.disabled = false;
    analyzeButton.classList.remove("saved", "error");
    analyzeLabel.textContent = "✨ Traduire (IA)";
    directButton.disabled = false;
    directLabel.textContent = "+ Direct (IA)";

    host.style.display = "block";
    container.classList.remove("visible");
    positionPopover();

    requestAnimationFrame(() => {
      if (container && host.style.display !== "none") {
        container.classList.add("visible");
      }
    });
  }

  function openPreviewPanel({ result = null, errorMessage = "", needsApiKey = false }) {
    isBusy = false;
    isPreviewOpen = true;
    compactBar.hidden = true;
    previewCard.hidden = false;

    previewWord.textContent = currentCapture.word;
    previewWord.title = currentCapture.word;
    previewBadge.textContent = result?.providerLabel || (needsApiKey ? "IA requise" : "Erreur IA");
    previewLang.value = result?.language || "Anglais";
    previewTranslation.value = result?.translation || "";
    previewNote.value = result?.note || "";

    if (!currentCapture.sentence && result?.example) {
      currentCapture.sentence = result.example;
    }
    if (currentCapture.sentence) {
      previewSentence.textContent = currentCapture.sentence;
      previewSentence.hidden = false;
    } else {
      previewSentence.hidden = true;
    }

    if (errorMessage) {
      previewError.textContent = errorMessage;
      previewError.hidden = false;
    } else {
      previewError.hidden = true;
    }
    setupButton.hidden = !needsApiKey;

    positionPopover();
    if (result) previewTranslation.focus({ preventScroll: true });
  }

  async function handleAnalyzeClick(event) {
    event.preventDefault();
    event.stopPropagation();
    if (!captureEnabled || isBusy || !currentCapture) return;
    const capture = currentCapture;

    isBusy = true;
    analyzeButton.disabled = true;
    directButton.disabled = true;
    analyzeLabel.textContent = "Analyse IA…";

    try {
      const response = await chrome.runtime.sendMessage({
        type: "analyze-vocab",
        word: currentCapture.word,
        sentence: currentCapture.sentence,
        langCode: currentCapture.langCode
      });

      if (currentCapture !== capture) return;
      if (response?.ok && response.result) {
        openPreviewPanel({ result: response.result });
      } else {
        openPreviewPanel({
          errorMessage: response?.error || "Erreur lors de l'analyse IA.",
          needsApiKey: Boolean(response?.needsApiKey)
        });
      }
    } catch {
      if (currentCapture !== capture) return;
      openPreviewPanel({
        errorMessage: "Impossible de joindre l’extension. Actualisez la page, puis réessayez."
      });
    }
  }

  async function handleDirectSaveClick(event) {
    event.preventDefault();
    event.stopPropagation();
    if (!captureEnabled || isBusy || !currentCapture) return;
    const capture = currentCapture;

    isBusy = true;
    analyzeButton.disabled = true;
    directButton.disabled = true;
    directLabel.textContent = "IA en cours…";

    try {
      const response = await chrome.runtime.sendMessage({
        type: "save-vocab",
        word: currentCapture.word,
        sentence: currentCapture.sentence,
        langCode: currentCapture.langCode,
        title: document.title,
        link: window.location.href,
        autoAnalyze: true
      });
      if (currentCapture !== capture) return;
      if (response?.ok) {
        analyzeButton.hidden = true;
        directButton.classList.add("btn-primary", "saved");
        directLabel.textContent = "✓ Enregistré (IA)";
        hideTimer = setTimeout(hideUI, 1100);
      } else {
        openPreviewPanel({
          errorMessage: response?.error || "Erreur IA.",
          needsApiKey: Boolean(response?.needsApiKey)
        });
      }
    } catch {
      if (currentCapture !== capture) return;
      openPreviewPanel({
        errorMessage: "Impossible de joindre l’extension. Actualisez la page, puis réessayez."
      });
    }
  }

  async function handlePreviewSave() {
    if (!captureEnabled || isBusy || !currentCapture) return;
    const capture = currentCapture;
    isBusy = true;
    previewSaveButton.disabled = true;
    previewSaveButton.textContent = "Enregistrement…";

    try {
      const response = await chrome.runtime.sendMessage({
        type: "save-vocab",
        word: currentCapture.word,
        translation: previewTranslation.value.trim(),
        note: previewNote.value.trim(),
        sentence: currentCapture.sentence,
        language: previewLang.value,
        langCode: currentCapture.langCode,
        title: document.title,
        link: window.location.href,
        autoAnalyze: false
      });
      if (currentCapture !== capture) return;
      if (response?.ok) {
        previewSaveButton.classList.add("saved");
        previewSaveButton.textContent = "✓ Enregistré";
      } else {
        previewSaveButton.classList.add("error");
        previewSaveButton.textContent = "Impossible";
      }
    } catch {
      if (currentCapture !== capture) return;
      previewSaveButton.classList.add("error");
      previewSaveButton.textContent = "Erreur";
    }

    hideTimer = setTimeout(hideUI, 950);
  }

  function ensureReminderUI() {
    if (reminderHost) return;

    reminderHost = document.createElement("div");
    reminderHost.id = "vocab-reminder-host";
    reminderHost.style.cssText = "all: initial; position: fixed; top: 0; left: 0; z-index: 2147483646; pointer-events: none;";

    const shadow = reminderHost.attachShadow({ mode: "closed" });
    const style = document.createElement("style");
    style.textContent = `
      :host { all: initial; }
      * { box-sizing: border-box; }
      .reminder-wrap {
        position: fixed;
        width: min(332px, calc(100vw - 24px));
        font: 500 12.5px/18px -apple-system, BlinkMacSystemFont, "Segoe UI", "Noto Sans", Helvetica, Arial, sans-serif;
        color: #1f2328;
        pointer-events: none;
        opacity: 0;
        transform: translateY(-8px) scale(0.98);
        transition: opacity 160ms ease, transform 160ms ease;
      }
      .reminder-wrap[hidden] { display: none; }
      .reminder-wrap.pos-top-right { top: 16px; right: 16px; }
      .reminder-wrap.pos-top-left { top: 16px; left: 16px; }
      .reminder-wrap.pos-bottom-right { bottom: 16px; right: 16px; transform: translateY(8px) scale(0.98); }
      .reminder-wrap.pos-bottom-left { bottom: 16px; left: 16px; transform: translateY(8px) scale(0.98); }
      .reminder-wrap.visible { opacity: 1; transform: translateY(0) scale(1); }
      .reminder {
        position: relative;
        display: flex;
        flex-direction: column;
        gap: 7px;
        padding: 11px 13px 12px;
        border: 1px solid #d1d9e0;
        border-radius: 10px;
        background: #ffffff;
        box-shadow: 0 12px 32px rgba(140, 149, 159, 0.35), 0 1px 0 rgba(31, 35, 40, 0.06);
        pointer-events: auto;
        overflow: hidden;
        user-select: text;
      }
      .reminder-head {
        display: flex;
        align-items: center;
        gap: 6px;
        padding-bottom: 7px;
        border-bottom: 1px solid rgba(209, 217, 224, 0.7);
      }
      .reminder-brand {
        display: grid;
        place-items: center;
        flex-shrink: 0;
        width: 17px;
        height: 17px;
        border-radius: 4px;
        background: #1f2328;
        color: #ffffff;
        font-size: 9.5px;
        font-weight: 700;
        line-height: 1;
      }
      .reminder-kicker {
        flex: 1;
        min-width: 0;
        color: #59636e;
        font-size: 10px;
        font-weight: 700;
        letter-spacing: 0.04em;
        text-transform: uppercase;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      .reminder-lang {
        flex-shrink: 0;
        padding: 0 6px;
        border: 1px solid #d1d9e0;
        border-radius: 2em;
        background: #eff2f5;
        color: #59636e;
        font-size: 10px;
        font-weight: 600;
        line-height: 16px;
      }
      .reminder-lang[data-lang="Anglais"] { border-color: rgba(84, 174, 255, 0.4); background: #ddf4ff; color: #0969da; }
      .reminder-lang[data-lang="Espagnol"] { border-color: rgba(212, 167, 44, 0.4); background: #fff8c5; color: #9a6700; }
      .reminder-lang[data-lang="Allemand"] { border-color: rgba(255, 129, 130, 0.4); background: #ffebe9; color: #cf222e; }
      .reminder-lang[data-lang="Français"] { border-color: rgba(74, 194, 107, 0.4); background: #dafbe1; color: #1a7f37; }
      .reminder-close {
        display: grid;
        place-items: center;
        flex-shrink: 0;
        width: 18px;
        height: 18px;
        padding: 0;
        border: 1px solid transparent;
        border-radius: 5px;
        background: transparent;
        color: #59636e;
        font: 400 14px/1 -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
        cursor: pointer;
      }
      .reminder-close:hover { background: #eff2f5; color: #1f2328; }
      .reminder-word {
        margin: 2px 0 0;
        color: #1f2328;
        font-size: 17px;
        font-weight: 700;
        line-height: 1.25;
        overflow-wrap: anywhere;
      }
      .reminder-sentence {
        margin: 0;
        padding: 5px 8px;
        border-left: 3px solid #d1d9e0;
        border-radius: 0 6px 6px 0;
        background: #f6f8fa;
        color: #59636e;
        font-size: 11.5px;
        line-height: 1.4;
        max-height: 58px;
        overflow: hidden;
      }
      .reminder-sentence[hidden] { display: none; }
      .reminder-sentence mark {
        padding: 0 2px;
        border-radius: 3px;
        background: #fff8c5;
        color: #1f2328;
        font-weight: 600;
      }
      .reminder-pending {
        margin: 0;
        color: #0969da;
        font-size: 11.5px;
        font-style: italic;
        line-height: 1.4;
      }
      .reminder-pending[hidden] { display: none; }
      .reminder-answer {
        display: flex;
        flex-direction: column;
        gap: 4px;
        padding-top: 7px;
        border-top: 1px dashed rgba(209, 217, 224, 0.9);
      }
      .reminder-answer[hidden] { display: none; }
      .reminder-answer.revealed { animation: reminder-reveal 220ms ease; }
      .reminder-translation {
        margin: 0;
        color: #0969da;
        font-size: 14px;
        font-weight: 600;
        line-height: 1.3;
        overflow-wrap: anywhere;
      }
      .reminder-note {
        margin: 0;
        color: #59636e;
        font-size: 11.5px;
        line-height: 1.4;
        overflow-wrap: anywhere;
      }
      .reminder-translation[hidden],
      .reminder-note[hidden] { display: none; }
      .reminder-progress {
        position: absolute;
        right: 0;
        bottom: 0;
        left: 0;
        height: 2px;
        background: rgba(209, 217, 224, 0.5);
        overflow: hidden;
      }
      .reminder-progress span {
        display: block;
        width: 100%;
        height: 100%;
        background: #1f883d;
        transform-origin: left center;
        animation: reminder-countdown var(--reminder-duration, 20000ms) linear forwards;
      }
      @keyframes reminder-countdown {
        from { transform: scaleX(1); }
        to { transform: scaleX(0); }
      }
      @keyframes reminder-reveal {
        from { opacity: 0; transform: translateY(3px); }
        to { opacity: 1; transform: translateY(0); }
      }
      @media (prefers-reduced-motion: reduce) {
        .reminder-wrap { transition: none; }
        .reminder-answer.revealed { animation: none; }
      }
      @media (prefers-color-scheme: dark) {
        .reminder {
          border-color: #30363d;
          background: #161b22;
          box-shadow: 0 12px 32px #010409, 0 1px 3px rgba(0, 0, 0, 0.45);
        }
        .reminder-head { border-bottom-color: rgba(48, 54, 61, 0.8); }
        .reminder-brand { background: #21262d; color: #f0f6fc; }
        .reminder-kicker { color: #8b949e; }
        .reminder-lang { border-color: rgba(110, 118, 129, 0.4); background: rgba(110, 118, 129, 0.15); color: #8b949e; }
        .reminder-lang[data-lang="Anglais"] { border-color: rgba(56, 139, 253, 0.4); background: rgba(56, 139, 253, 0.15); color: #58a6ff; }
        .reminder-lang[data-lang="Espagnol"] { border-color: rgba(187, 128, 9, 0.4); background: rgba(187, 128, 9, 0.15); color: #d29922; }
        .reminder-lang[data-lang="Allemand"] { border-color: rgba(248, 81, 73, 0.4); background: rgba(248, 81, 73, 0.15); color: #ff7b72; }
        .reminder-lang[data-lang="Français"] { border-color: rgba(46, 160, 67, 0.4); background: rgba(46, 160, 67, 0.15); color: #3fb950; }
        .reminder-close { color: #8b949e; }
        .reminder-close:hover { background: #21262d; color: #e6edf3; }
        .reminder-word { color: #e6edf3; }
        .reminder-sentence { border-left-color: #30363d; background: #0d1117; color: #8b949e; }
        .reminder-sentence mark { background: rgba(187, 128, 9, 0.3); color: #f0f6fc; }
        .reminder-pending { color: #58a6ff; }
        .reminder-answer { border-top-color: rgba(48, 54, 61, 0.9); }
        .reminder-translation { color: #58a6ff; }
        .reminder-note { color: #8b949e; }
        .reminder-progress { background: rgba(48, 54, 61, 0.6); }
        .reminder-progress span { background: #2ea043; }
      }
    `;

    reminderWrap = document.createElement("div");
    reminderWrap.className = "reminder-wrap pos-top-right";
    reminderWrap.hidden = true;

    reminderCard = document.createElement("aside");
    reminderCard.className = "reminder";
    reminderCard.setAttribute("aria-live", "polite");

    const head = document.createElement("div");
    head.className = "reminder-head";

    const brand = document.createElement("span");
    brand.className = "reminder-brand";
    brand.textContent = "V";
    brand.setAttribute("aria-hidden", "true");

    const kicker = document.createElement("span");
    kicker.className = "reminder-kicker";
    kicker.textContent = "Rappel de vocabulaire";

    reminderLang = document.createElement("span");
    reminderLang.className = "reminder-lang";

    const closeButton = document.createElement("button");
    closeButton.type = "button";
    closeButton.className = "reminder-close";
    closeButton.setAttribute("aria-label", "Fermer le rappel");
    closeButton.title = "Fermer";
    closeButton.textContent = "×";
    closeButton.addEventListener("click", () => hideReminder());

    head.append(brand, kicker, reminderLang, closeButton);

    reminderWord = document.createElement("p");
    reminderWord.className = "reminder-word";

    reminderSentence = document.createElement("p");
    reminderSentence.className = "reminder-sentence";
    reminderSentence.hidden = true;

    reminderPending = document.createElement("p");
    reminderPending.className = "reminder-pending";
    reminderPending.textContent = "La traduction se dévoile dans un instant…";
    reminderPending.hidden = true;

    reminderAnswer = document.createElement("div");
    reminderAnswer.className = "reminder-answer";

    reminderTranslation = document.createElement("p");
    reminderTranslation.className = "reminder-translation";

    reminderNote = document.createElement("p");
    reminderNote.className = "reminder-note";

    reminderAnswer.append(reminderTranslation, reminderNote);

    const progressTrack = document.createElement("div");
    progressTrack.className = "reminder-progress";
    progressTrack.setAttribute("aria-hidden", "true");
    reminderProgress = document.createElement("span");
    progressTrack.append(reminderProgress);

    reminderCard.append(head, reminderWord, reminderSentence, reminderPending, reminderAnswer, progressTrack);
    reminderWrap.append(reminderCard);
    shadow.append(style, reminderWrap);
    (document.body || document.documentElement).appendChild(reminderHost);
  }

  function renderReminderSentence(sentence, word) {
    reminderSentence.replaceChildren();
    const cleanWord = word.trim();
    if (!cleanWord) {
      reminderSentence.textContent = sentence;
      return;
    }

    const escaped = cleanWord.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const parts = sentence.split(new RegExp(`(${escaped})`, "gi"));
    for (const part of parts) {
      if (!part) continue;
      if (part.toLowerCase() === cleanWord.toLowerCase()) {
        const mark = document.createElement("mark");
        mark.textContent = part;
        reminderSentence.append(mark);
      } else {
        reminderSentence.append(document.createTextNode(part));
      }
    }
  }

  function hideReminder() {
    reminderRevision++;
    if (reminderRevealTimer) {
      clearTimeout(reminderRevealTimer);
      reminderRevealTimer = null;
    }
    if (reminderHideTimer) {
      clearTimeout(reminderHideTimer);
      reminderHideTimer = null;
    }
    if (!reminderWrap) return;
    reminderWrap.classList.remove("visible");
    reminderWrap.hidden = true;
  }

  function showReminder(reminder) {
    if (!captureEnabled) return false;
    const word = typeof reminder?.word === "string" ? reminder.word.trim() : "";
    if (!word || document.visibilityState !== "visible") return false;

    ensureReminderUI();
    if (!reminderHost.isConnected) {
      (document.body || document.documentElement).appendChild(reminderHost);
    }

    hideReminder();
    const revision = reminderRevision;

    const durationSec = REMINDER_DURATIONS_SEC.includes(Number(reminder.durationSec))
      ? Number(reminder.durationSec)
      : 20;
    const durationMs = durationSec * 1000;
    const mode = REMINDER_MODES.includes(reminder.mode) ? reminder.mode : "reveal";
    const position = REMINDER_POSITIONS.includes(reminder.position) ? reminder.position : "top-right";

    reminderWrap.classList.remove(...reminderPositions.map(p => `pos-${p}`));
    reminderWrap.classList.add(`pos-${position}`);

    reminderWord.textContent = word;
    reminderLang.textContent = reminder.language || "Autre";
    reminderLang.dataset.lang = reminder.language || "Autre";

    const sentence = typeof reminder.sentence === "string" ? reminder.sentence.trim() : "";
    if (sentence) {
      renderReminderSentence(sentence, word);
      reminderSentence.hidden = false;
    } else {
      reminderSentence.replaceChildren();
      reminderSentence.hidden = true;
    }

    const translation = typeof reminder.translation === "string" ? reminder.translation.trim() : "";
    const note = typeof reminder.note === "string" ? reminder.note.trim() : "";
    const hasAnswer = Boolean(translation || note);

    reminderTranslation.textContent = translation;
    reminderTranslation.hidden = !translation;
    reminderNote.textContent = note;
    reminderNote.hidden = !note;

    reminderAnswer.hidden = true;
    reminderAnswer.classList.remove("revealed");
    reminderPending.hidden = true;

    reminderCard.style.setProperty("--reminder-duration", `${durationMs}ms`);

    reminderWrap.hidden = false;
    reminderWrap.classList.remove("visible");
    reminderProgress.style.animation = "none";
    void reminderProgress.offsetWidth;
    reminderProgress.style.animation = "";

    requestAnimationFrame(() => {
      if (revision === reminderRevision && reminderWrap) reminderWrap.classList.add("visible");
    });

    if (mode === "reveal" && hasAnswer) {
      reminderPending.hidden = false;
      const revealDelay = Math.max(2500, Math.min(6000, Math.round(durationMs * 0.3)));
      reminderRevealTimer = setTimeout(() => {
        reminderRevealTimer = null;
        if (revision !== reminderRevision) return;
        reminderPending.hidden = true;
        reminderAnswer.hidden = false;
        reminderAnswer.classList.add("revealed");
      }, revealDelay);
    } else if (hasAnswer) {
      reminderAnswer.hidden = false;
      reminderAnswer.classList.add("revealed");
    }

    reminderHideTimer = setTimeout(() => {
      reminderHideTimer = null;
      if (revision !== reminderRevision) return;
      reminderWrap.classList.remove("visible");
      setTimeout(() => {
        if (revision === reminderRevision && reminderWrap) reminderWrap.hidden = true;
      }, 200);
    }, durationMs);

    return true;
  }

  function scheduleSelectionCheck() {
    if (!captureEnabled || isBusy || isPreviewOpen) return;
    if (showTimer) clearTimeout(showTimer);
    showTimer = setTimeout(showBarForSelection, 15);
  }

  document.addEventListener("mouseup", scheduleSelectionCheck, true);
  document.addEventListener("keyup", event => {
    if (event.key === "Escape") {
      hideUI();
      return;
    }
    if (event.shiftKey || event.key.startsWith("Arrow")) {
      scheduleSelectionCheck();
    }
  }, true);

  document.addEventListener("pointerdown", event => {
    if (!host || host.style.display === "none" || isBusy) return;
    if (event.target !== host) hideUI();
  }, true);

  document.addEventListener("selectionchange", () => {
    if (isBusy || isPreviewOpen || !host || host.style.display === "none") return;
    const selection = window.getSelection();
    if (!selection || selection.isCollapsed || !selection.toString().trim()) {
      hideUI();
    }
  });

  window.addEventListener("scroll", () => {
    if (!isBusy && !isPreviewOpen && host && host.style.display !== "none") hideUI();
  }, { passive: true });

  window.addEventListener("resize", () => {
    if (isPreviewOpen) {
      positionPopover();
      return;
    }
    if (!isBusy && host && host.style.display !== "none") hideUI();
  }, { passive: true });
})();
