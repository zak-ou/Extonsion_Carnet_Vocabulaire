(() => {
  if (window.__vocabContextLoaded) return;
  window.__vocabContextLoaded = true;

  const HOST_ID = "vocab-context-selection-host";
  const BLOCK_SELECTOR = "p, li, blockquote, td, th, dd, dt, h1, h2, h3, h4, h5, h6, figcaption, pre, article, section, div";
  let host = null;
  let bar = null;
  let saveButton = null;
  let saveLabel = null;
  let translateToggle = null;
  let translationInput = null;
  let currentCapture = null;
  let isBusy = false;
  let showTimer = null;
  let hideTimer = null;

  function ensureUI() {
    if (host) return;

    host = document.createElement("div");
    host.id = HOST_ID;
    host.style.cssText = "all: initial; position: fixed; top: 0; left: 0; z-index: 2147483647; pointer-events: none;";

    const shadow = host.attachShadow({ mode: "closed" });
    const style = document.createElement("style");
    style.textContent = `
      :host { all: initial; }
      .bar {
        position: fixed;
        top: 0;
        left: 0;
        display: inline-flex;
        align-items: center;
        gap: 4px;
        padding: 4px;
        border: 1px solid #d1d9e0;
        border-radius: 8px;
        background: #ffffff;
        box-shadow: 0 8px 24px rgba(140, 149, 159, 0.25), 0 1px 0 rgba(31, 35, 40, 0.06);
        font: 500 12.5px/18px -apple-system, BlinkMacSystemFont, "Segoe UI", "Noto Sans", Helvetica, Arial, sans-serif;
        pointer-events: auto;
        user-select: none;
        opacity: 0;
        transform: translateY(4px) scale(0.97);
        transition: opacity 100ms ease, transform 100ms ease;
      }
      .bar.visible {
        opacity: 1;
        transform: translateY(0) scale(1);
      }
      button {
        display: inline-flex;
        align-items: center;
        gap: 5px;
        padding: 4px 10px;
        border: 1px solid rgba(31, 35, 40, 0.15);
        border-radius: 6px;
        font: inherit;
        font-weight: 600;
        cursor: pointer;
        transition: background-color 80ms ease;
      }
      .btn-save {
        background: #1f883d;
        color: #ffffff;
      }
      .btn-save:hover:not(:disabled) {
        background: #1a7f37;
      }
      .btn-save.saved {
        background: #1a7f37;
      }
      .btn-save.error {
        background: #cf222e;
      }
      .btn-translate {
        padding: 4px 8px;
        border-color: #d1d9e0;
        background: #f6f8fa;
        color: #1f2328;
        font-weight: 500;
      }
      .btn-translate:hover:not(:disabled) {
        background: #eff2f5;
      }
      .input-translation {
        width: 170px;
        padding: 4px 8px;
        border: 1px solid #d1d9e0;
        border-radius: 6px;
        background: #ffffff;
        color: #1f2328;
        font: inherit;
        outline: none;
      }
      .input-translation:focus {
        border-color: #0969da;
        box-shadow: inset 0 0 0 1px #0969da;
      }
      .input-translation[hidden],
      .btn-translate[hidden] {
        display: none;
      }
      button:disabled {
        cursor: default;
      }
      svg {
        width: 13px;
        height: 13px;
        flex-shrink: 0;
      }
      @media (prefers-color-scheme: dark) {
        .bar {
          border-color: #30363d;
          background: #161b22;
          box-shadow: 0 8px 24px #010409, 0 1px 3px rgba(0, 0, 0, 0.4);
        }
        .btn-save {
          border-color: rgba(240, 246, 252, 0.15);
          background: #238636;
        }
        .btn-save:hover:not(:disabled),
        .btn-save.saved {
          background: #2ea043;
        }
        .btn-save.error {
          background: #da3633;
        }
        .btn-translate {
          border-color: #30363d;
          background: #21262d;
          color: #e6edf3;
        }
        .btn-translate:hover:not(:disabled) {
          background: #30363d;
        }
        .input-translation {
          border-color: #30363d;
          background: #0d1117;
          color: #e6edf3;
        }
        .input-translation:focus {
          border-color: #4493f8;
          box-shadow: inset 0 0 0 1px #4493f8;
        }
      }
    `;

    bar = document.createElement("div");
    bar.className = "bar";

    saveButton = document.createElement("button");
    saveButton.type = "button";
    saveButton.className = "btn-save";

    const icon = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    icon.setAttribute("viewBox", "0 0 16 16");
    icon.setAttribute("fill", "none");
    icon.setAttribute("aria-hidden", "true");
    const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
    path.setAttribute("d", "M2.5 3.5A1.5 1.5 0 0 1 4 2h8a1.5 1.5 0 0 1 1.5 1.5v9a1.5 1.5 0 0 1-1.5 1.5H4a1.5 1.5 0 0 1-1.5-1.5v-9ZM5 5.5h6M5 8h6M5 10.5h3.5");
    path.setAttribute("stroke", "currentColor");
    path.setAttribute("stroke-width", "1.4");
    path.setAttribute("stroke-linecap", "round");
    icon.appendChild(path);

    saveLabel = document.createElement("span");
    saveLabel.textContent = "+ Vocabulaire";
    saveButton.append(icon, saveLabel);

    translateToggle = document.createElement("button");
    translateToggle.type = "button";
    translateToggle.className = "btn-translate";
    translateToggle.title = "Ajouter une traduction avant d'enregistrer";
    translateToggle.textContent = "+ Traduction";

    translationInput = document.createElement("input");
    translationInput.type = "text";
    translationInput.className = "input-translation";
    translationInput.placeholder = "Traduction…";
    translationInput.hidden = true;

    const keepSelection = event => {
      event.preventDefault();
      event.stopPropagation();
    };
    saveButton.addEventListener("pointerdown", keepSelection);
    saveButton.addEventListener("mousedown", keepSelection);
    saveButton.addEventListener("click", handleSaveClick);

    translateToggle.addEventListener("pointerdown", keepSelection);
    translateToggle.addEventListener("mousedown", keepSelection);
    translateToggle.addEventListener("click", event => {
      event.preventDefault();
      event.stopPropagation();
      translateToggle.hidden = true;
      translationInput.hidden = false;
      positionBar();
      translationInput.focus();
    });

    translationInput.addEventListener("keydown", event => {
      if (event.key === "Enter") {
        event.preventDefault();
        handleSaveClick(event);
      } else if (event.key === "Escape") {
        event.preventDefault();
        hideBar();
      }
    });

    bar.append(translationInput, translateToggle, saveButton);
    shadow.append(style, bar);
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

  function hideBar() {
    clearTimers();
    if (!host || !bar) return;
    bar.classList.remove("visible");
    saveButton.classList.remove("saved", "error");
    saveButton.disabled = false;
    saveLabel.textContent = "+ Vocabulaire";
    translateToggle.hidden = false;
    translationInput.hidden = true;
    translationInput.value = "";
    host.style.display = "none";
    isBusy = false;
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

  function positionBar() {
    if (!bar || !currentCapture?.rect) return;
    const { rect } = currentCapture;
    const margin = 8;
    const width = bar.offsetWidth || 210;
    const height = bar.offsetHeight || 36;

    let left = rect.left + rect.width / 2 - width / 2;
    left = Math.max(margin, Math.min(left, window.innerWidth - width - margin));

    let top = rect.top - height - margin;
    if (top < margin) top = rect.bottom + margin;
    top = Math.max(margin, Math.min(top, window.innerHeight - height - margin));

    bar.style.left = `${Math.round(left)}px`;
    bar.style.top = `${Math.round(top)}px`;
  }

  function showBarForSelection() {
    if (isBusy) return;
    if (host && host.style.display !== "none" && !translationInput.hidden) return;

    const selection = window.getSelection();
    if (!selection || selection.isCollapsed) {
      hideBar();
      return;
    }

    const word = selection.toString().replace(/\s+/g, " ").trim();
    if (!word || word.length > 120) {
      hideBar();
      return;
    }

    if (isEditableTarget(selection.anchorNode) || isEditableTarget(selection.focusNode)) {
      hideBar();
      return;
    }

    const range = selection.getRangeAt(0);
    const rect = getSelectionRect(selection);
    if (!rect || (rect.width === 0 && rect.height === 0)) {
      hideBar();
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

    saveButton.classList.remove("saved", "error");
    saveButton.disabled = false;
    saveLabel.textContent = "+ Vocabulaire";
    translateToggle.hidden = false;
    translationInput.hidden = true;
    translationInput.value = "";

    host.style.display = "block";
    bar.classList.remove("visible");
    positionBar();

    requestAnimationFrame(() => {
      if (bar && host.style.display !== "none") {
        bar.classList.add("visible");
      }
    });
  }

  async function handleSaveClick(event) {
    event.preventDefault();
    event.stopPropagation();
    if (isBusy || !currentCapture) return;

    isBusy = true;
    saveButton.disabled = true;
    saveLabel.textContent = "Enregistrement…";

    try {
      const response = await chrome.runtime.sendMessage({
        type: "save-vocab",
        word: currentCapture.word,
        translation: translationInput.value.trim(),
        sentence: currentCapture.sentence,
        langCode: currentCapture.langCode,
        title: document.title,
        link: window.location.href
      });

      if (response?.ok) {
        saveButton.classList.add("saved");
        saveLabel.textContent = "✓ Enregistré";
      } else {
        saveButton.classList.add("error");
        saveLabel.textContent = "Impossible";
      }
    } catch {
      saveButton.classList.add("error");
      saveLabel.textContent = "Rechargez la page";
    }

    hideTimer = setTimeout(() => {
      hideBar();
    }, 1100);
  }

  function scheduleSelectionCheck() {
    if (isBusy) return;
    if (showTimer) clearTimeout(showTimer);
    showTimer = setTimeout(showBarForSelection, 15);
  }

  document.addEventListener("mouseup", scheduleSelectionCheck, true);
  document.addEventListener("keyup", event => {
    if (event.key === "Escape") {
      hideBar();
      return;
    }
    if (event.shiftKey || event.key.startsWith("Arrow")) {
      scheduleSelectionCheck();
    }
  }, true);

  document.addEventListener("pointerdown", event => {
    if (!host || host.style.display === "none" || isBusy) return;
    if (event.target !== host) hideBar();
  }, true);

  document.addEventListener("selectionchange", () => {
    if (isBusy || !host || host.style.display === "none") return;
    if (!translationInput.hidden) return;
    const selection = window.getSelection();
    if (!selection || selection.isCollapsed || !selection.toString().trim()) {
      hideBar();
    }
  });

  window.addEventListener("scroll", () => {
    if (!isBusy && host && host.style.display !== "none" && translationInput.hidden) hideBar();
  }, { passive: true });

  window.addEventListener("resize", () => {
    if (!isBusy && host && host.style.display !== "none") hideBar();
  }, { passive: true });
})();
