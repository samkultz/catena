const panels = document.querySelectorAll(".panel");
const documentGrid = document.querySelector("#documents");
const documentPanels = document.querySelectorAll(".document-panel");
const documentToggles = document.querySelectorAll(".document-toggle");
const emptyDocumentsMessage = document.querySelector("#empty-documents-message");
const menuToggle = document.querySelector("#menu-toggle");
const menu = document.querySelector("#collection-menu");
const backdrop = document.querySelector("#menu-backdrop");
const container = document.querySelector(".container");
const collectionToggles = document.querySelectorAll(".collection-toggle");
const searchInput = document.querySelector("#search-input");
const searchCommentsToggle = document.querySelector(".search-scope-toggle input[type='checkbox']");
const disableAnimationsToggle = document.querySelector("#disable-animations-toggle");
const simpleGraphicsToggle = document.querySelector("#simple-graphics-toggle");
const COLLECTION_STORAGE_KEY = "catena:collections";
const DOCUMENT_STORAGE_KEY = "catena:active-documents";
const PANEL_STORAGE_KEY = "catena:open-panels";
const DISABLE_ANIMATIONS_STORAGE_KEY = "catena:disable-animations";
const SIMPLE_GRAPHICS_STORAGE_KEY = "catena:simple-graphics";
const MENU_OPEN_MS = 300;
const MENU_CLOSE_MS = 400;
const DOCUMENT_PANEL_ANIMATION_MS = 420;
const headerHighlightTargets = document.querySelectorAll(".panel-header");
const commentHighlightTargets = document.querySelectorAll(".comment-meta, .comment-text");

function readStorage(key, fallback) {
    try {
        const rawValue = window.localStorage.getItem(key);

        if (!rawValue) {
            return fallback;
        }

        return JSON.parse(rawValue);
    } catch {
        return fallback;
    }
}

function writeStorage(key, value) {
    try {
        window.localStorage.setItem(key, JSON.stringify(value));
    } catch {
        // Ignore storage failures so the widget still works normally.
    }
}

function setPressedButtonState(button, isPressed) {
    if (!button) {
        return;
    }

    if (button.type === "checkbox") {
        button.checked = isPressed;
        return;
    }

    button.classList.toggle("active", isPressed);
    button.setAttribute("aria-pressed", String(isPressed));
}

function isAnimationsDisabled() {
    return document.body.classList.contains("animations-disabled");
}

function setDisplayPreference(button, bodyClass, storageKey, isActive, { persist = true } = {}) {
    setPressedButtonState(button, isActive);
    document.body.classList.toggle(bodyClass, isActive);

    if (persist) {
        writeStorage(storageKey, isActive);
    }
}

function restoreDisplayPreferences() {
    setDisplayPreference(
        disableAnimationsToggle,
        "animations-disabled",
        DISABLE_ANIMATIONS_STORAGE_KEY,
        readStorage(DISABLE_ANIMATIONS_STORAGE_KEY, false) === true,
        { persist: false },
    );
    setDisplayPreference(
        simpleGraphicsToggle,
        "simple-graphics",
        SIMPLE_GRAPHICS_STORAGE_KEY,
        readStorage(SIMPLE_GRAPHICS_STORAGE_KEY, false) === true,
        { persist: false },
    );
}

function getActiveDocumentIds() {
    return Array.from(documentToggles)
        .filter((toggle) => toggle.getAttribute("aria-pressed") === "true")
        .map((toggle) => toggle.dataset.documentToggle)
        .filter(Boolean);
}

function setDocumentButtonState(toggle, isActive) {
    toggle.classList.toggle("active", isActive);
    toggle.setAttribute("aria-pressed", String(isActive));
}

function isPanelHeaderDisabled(header) {
    return header?.getAttribute("aria-disabled") === "true";
}

function isDocumentActive(documentPanel) {
    return Boolean(
        documentPanel &&
        documentPanel.classList.contains("document-active") &&
        !documentPanel.hidden,
    );
}

function isPanelInActiveDocument(panel) {
    return isDocumentActive(panel.closest(".document-panel"));
}

function persistActiveDocuments() {
    writeStorage(DOCUMENT_STORAGE_KEY, getActiveDocumentIds());
}

function clearDocumentVisibilityTimer(documentPanel) {
    if (!documentPanel._visibilityTimer) {
        return;
    }

    window.clearTimeout(documentPanel._visibilityTimer);
    documentPanel._visibilityTimer = null;
}

function updateDocumentGridColumns() {
    if (!documentGrid) {
        return;
    }

    const visibleDocumentCount = Array.from(documentPanels)
        .filter((documentPanel) => !documentPanel.hidden)
        .length;

    documentGrid.style.setProperty(
        "--active-document-count",
        String(Math.max(1, visibleDocumentCount)),
    );
}

function showDocumentPanel(documentPanel, { animate = true } = {}) {
    clearDocumentVisibilityTimer(documentPanel);
    documentPanel.style.maxHeight = "";

    if (!animate || isAnimationsDisabled()) {
        documentPanel.hidden = false;
        documentPanel.classList.add("document-active");
        documentPanel.classList.remove("document-opening", "document-closing");
        return;
    }

    documentPanel.hidden = false;
    documentPanel.classList.remove("document-active", "document-closing");
    documentPanel.classList.add("document-opening");
    void documentPanel.offsetHeight;

    documentPanel.classList.add("document-active");
    documentPanel.classList.remove("document-opening");

    documentPanel._visibilityTimer = window.setTimeout(() => {
        documentPanel._visibilityTimer = null;
        updateDocumentGridColumns();
    }, DOCUMENT_PANEL_ANIMATION_MS);
}

function hideDocumentPanel(documentPanel, { animate = true } = {}) {
    clearDocumentVisibilityTimer(documentPanel);
    documentPanel.style.maxHeight = "";

    if (documentPanel.hidden) {
        documentPanel.classList.remove("document-active", "document-opening", "document-closing");
        return;
    }

    if (!animate || isAnimationsDisabled()) {
        documentPanel.hidden = true;
        documentPanel.classList.remove("document-active", "document-opening", "document-closing");
        return;
    }

    documentPanel.classList.remove("document-opening");
    documentPanel.classList.add("document-closing");
    void documentPanel.offsetHeight;
    documentPanel.classList.remove("document-active");

    documentPanel._visibilityTimer = window.setTimeout(() => {
        documentPanel.hidden = true;
        documentPanel.classList.remove("document-closing");
        documentPanel._visibilityTimer = null;
        updateDocumentGridColumns();
    }, DOCUMENT_PANEL_ANIMATION_MS);
}

function syncDocumentVisibility({ persist = true, animate = true } = {}) {
    const activeDocumentIds = new Set(getActiveDocumentIds());

    for (const documentPanel of documentPanels) {
        const isActive = activeDocumentIds.has(documentPanel.dataset.documentId);

        if (isActive) {
            showDocumentPanel(documentPanel, { animate });
        } else {
            hideDocumentPanel(documentPanel, { animate });
        }
    }

    updateDocumentGridColumns();

    if (emptyDocumentsMessage) {
        emptyDocumentsMessage.hidden = activeDocumentIds.size > 0;
    }

    if (persist) {
        persistActiveDocuments();
    }

    syncSearchResults();
}

function updateMenuPush() {
    if (!container) {
        return;
    }

    const { right } = container.getBoundingClientRect();
    const shift = Math.max(0, window.innerWidth - right);

    document.body.style.setProperty("--menu-open-shift", `${shift}px`);
}

function escapeRegExp(text) {
    return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function getSearchableText(element) {
    if (!element) {
        return "";
    }
    return (element.dataset.searchText ?? "").toLocaleLowerCase();
}

function getOpenPanelIds() {
    return Array.from(panels)
        .filter((panel) => panel.classList.contains("open") && panel.dataset.searchOpenedByFilter !== "true")
        .map((panel) => panel.dataset.panelId)
        .filter(Boolean);
}

function persistOpenPanels() {
    writeStorage(PANEL_STORAGE_KEY, getOpenPanelIds());
}

function persistCollections() {
    const enabledCollections = Array.from(collectionToggles)
        .filter((toggle) => toggle.checked)
        .map((toggle) => toggle.value);

    writeStorage(COLLECTION_STORAGE_KEY, enabledCollections);
}

function openPanel(panel) {
    const header = panel.querySelector(".panel-header");
    const collapse = panel.querySelector(".panel-collapse");

    if (panel.classList.contains("open")) {
        updatePanelHeight(panel);
        return;
    }

    if (collapse) {
        collapse.style.maxHeight = "0px";
        void collapse.offsetHeight;
    }

    panel.classList.add("open");

    if (header) {
        header.setAttribute("aria-expanded", "true");
    }

    updatePanelHeight(panel);
}

function hasSelectionWithin(element) {
    const selection = window.getSelection();

    return Boolean(
        selection &&
        !selection.isCollapsed &&
        element &&
        element.contains(selection.anchorNode),
    );
}

function applyHighlight(element, query) {
    const originalText = element.dataset.originalText ?? element.textContent ?? "";

    if (!("originalText" in element.dataset)) {
        element.dataset.originalText = originalText;
    }

    if (!query) {
        element.textContent = originalText;
        return;
    }

    const regex = new RegExp(escapeRegExp(query), "gi");
    const fragment = document.createDocumentFragment();
    let lastIndex = 0;

    for (const match of originalText.matchAll(regex)) {
        const matchIndex = match.index ?? 0;
        const matchText = match[0];

        fragment.append(document.createTextNode(originalText.slice(lastIndex, matchIndex)));

        const highlight = document.createElement("span");
        highlight.className = "search-underline";
        highlight.textContent = matchText;
        fragment.append(highlight);

        lastIndex = matchIndex + matchText.length;
    }

    fragment.append(document.createTextNode(originalText.slice(lastIndex)));
    element.replaceChildren(fragment);
}

function applySearchHighlights(query, includeComments) {
    for (const target of headerHighlightTargets) {
        applyHighlight(target, query);
    }

    for (const target of commentHighlightTargets) {
        applyHighlight(target, includeComments ? query : "");
    }
}

function shouldSearchComments() {
    return searchCommentsToggle?.checked ?? true;
}

function restorePanel(panel) {
    const header = panel.querySelector(".panel-header");
    const collapse = panel.querySelector(".panel-collapse");
    const panelBody = panel.querySelector(".panel-body");

    panel.classList.add("open");

    if (header) {
        header.setAttribute("aria-expanded", "true");
    }

    if (!collapse) {
        return;
    }

    const previousCollapseTransition = collapse.style.transition;
    const previousBodyTransition = panelBody ? panelBody.style.transition : "";

    collapse.style.transition = "none";
    if (panelBody) {
        panelBody.style.transition = "none";
    }

    collapse.style.maxHeight = `${collapse.scrollHeight}px`;
    void collapse.offsetHeight;

    collapse.style.transition = previousCollapseTransition;
    if (panelBody) {
        panelBody.style.transition = previousBodyTransition;
    }

}

function closePanel(panel) {
    const header = panel.querySelector(".panel-header");
    const collapse = panel.querySelector(".panel-collapse");

    if (collapse) {
        collapse.style.maxHeight = `${collapse.scrollHeight}px`;
        void collapse.offsetHeight;
    }

    panel.classList.remove("open");

    if (header) {
        header.setAttribute("aria-expanded", "false");
    }

    if (collapse) {
        collapse.style.maxHeight = "0px";
    }

}

function updatePanelHeight(panel) {
    const collapse = panel.querySelector(".panel-collapse");

    if (!collapse) {
        return;
    }

    collapse.style.maxHeight = panel.classList.contains("open")
        ? collapse.scrollHeight + "px"
        : "0px";
}

function isCommentCollectionVisible(commentItem) {
    return commentItem.dataset.collectionVisible !== "false";
}

function isCommentSearchVisible(commentItem) {
    return commentItem.dataset.searchVisible !== "false";
}

function isCommentVisible(commentItem) {
    return isCommentCollectionVisible(commentItem) && isCommentSearchVisible(commentItem);
}

function applyCommentVisibility(commentItem) {
    if (isCommentVisible(commentItem)) {
        showCommentItem(commentItem);
    } else {
        hideCommentItem(commentItem);
    }
}

function freezePanelHeight(panel) {
    const collapse = panel.querySelector(".panel-collapse");

    if (!collapse || !panel.classList.contains("open")) {
        return;
    }

    collapse.style.maxHeight = `${collapse.scrollHeight}px`;
}

function syncCommentSpacing(panel) {
    const commentItems = panel.querySelectorAll(".comment-item");
    let seenVisibleComment = false;

    for (const commentItem of commentItems) {
        commentItem.classList.remove("comment-spaced");

        if (!isCommentVisible(commentItem)) {
            continue;
        }

        if (seenVisibleComment) {
            commentItem.classList.add("comment-spaced");
        } else {
            seenVisibleComment = true;
        }
    }
}

function clearCommentTransition(commentItem) {
    if (!commentItem._transitionHandler) {
        return;
    }

    commentItem.removeEventListener("transitionend", commentItem._transitionHandler);
    commentItem._transitionHandler = null;
}

function showCommentItem(commentItem) {
    if (!commentItem.classList.contains("comment-hidden")) {
        return;
    }

    clearCommentTransition(commentItem);

    if (isAnimationsDisabled()) {
        commentItem.classList.remove("comment-hidden");
        commentItem.style.height = "auto";
        return;
    }

    const startHeight = commentItem.getBoundingClientRect().height;

    commentItem.classList.remove("comment-hidden");
    commentItem.style.height = "auto";

    const targetHeight = commentItem.scrollHeight;

    commentItem.style.height = `${startHeight}px`;
    void commentItem.offsetHeight;
    commentItem.classList.remove("comment-hidden");

    commentItem._transitionHandler = (event) => {
        if (event.propertyName !== "height") {
            return;
        }

        clearCommentTransition(commentItem);
        commentItem.style.height = "auto";
    };

    commentItem.addEventListener("transitionend", commentItem._transitionHandler);
    commentItem.style.height = `${targetHeight}px`;
}

function hideCommentItem(commentItem) {
    if (commentItem.classList.contains("comment-hidden")) {
        return;
    }

    clearCommentTransition(commentItem);

    if (isAnimationsDisabled()) {
        commentItem.classList.add("comment-hidden");
        commentItem.style.height = "0px";
        return;
    }

    const startHeight = commentItem.getBoundingClientRect().height;

    commentItem.style.height = `${startHeight}px`;
    void commentItem.offsetHeight;
    commentItem.classList.add("comment-hidden");
    commentItem.style.height = "0px";

    commentItem._transitionHandler = (event) => {
        if (event.propertyName !== "height") {
            return;
        }

        clearCommentTransition(commentItem);
    };

    commentItem.addEventListener("transitionend", commentItem._transitionHandler);
}

function clearSearchOpenState(panel) {
    if (panel.dataset.searchOpenedByFilter === "true") {
        closePanel(panel);
    }

    delete panel.dataset.searchOpenedByFilter;
    delete panel.dataset.searchLockOpen;
}

if (typeof ResizeObserver !== "undefined") {
    const panelBodyObserver = new ResizeObserver((entries) => {
        for (const entry of entries) {
            const panel = entry.target.closest(".panel");

            if (!panel || !panel.classList.contains("open")) {
                continue;
            }

            updatePanelHeight(panel);
        }
    });

    for (const panel of panels) {
        const panelBody = panel.querySelector(".panel-body");

        if (panelBody) {
            panelBodyObserver.observe(panelBody);
        }
    }
}

function setMenuOpen(isOpen) {
    if (!menuToggle || !menu || !backdrop) {
        return;
    }

    if (document.body._menuCloseTimer) {
        window.clearTimeout(document.body._menuCloseTimer);
        document.body._menuCloseTimer = null;
    }

    menuToggle.setAttribute("aria-expanded", String(isOpen));
    menu.setAttribute("aria-hidden", String(!isOpen));

    if (isOpen) {
        updateMenuPush();
        document.body.classList.remove("menu-closing");
        menu.classList.add("open");
        document.body.classList.add("menu-open");

        if (backdrop._hideTimer) {
            window.clearTimeout(backdrop._hideTimer);
            backdrop._hideTimer = null;
        }

        backdrop.hidden = false;
        void backdrop.offsetHeight;
        backdrop.classList.add("open");
        return;
    }

    document.body.classList.add("menu-closing");
    menu.classList.remove("open");
    document.body.classList.remove("menu-open");
    backdrop.classList.remove("open");

    if (isAnimationsDisabled()) {
        document.body.classList.remove("menu-closing");
        backdrop.hidden = true;
        return;
    }

    document.body._menuCloseTimer = window.setTimeout(() => {
        document.body.classList.remove("menu-closing");
        document.body._menuCloseTimer = null;
    }, MENU_CLOSE_MS);

    backdrop._hideTimer = window.setTimeout(() => {
        backdrop.hidden = true;
        backdrop._hideTimer = null;
    }, MENU_CLOSE_MS);
}

function syncSearchResults() {
    const query = (searchInput?.value || "").trim().toLocaleLowerCase();
    const includeComments = shouldSearchComments();
    const searchComments = Boolean(query && includeComments);

    applySearchHighlights(query, includeComments);

    for (const panel of panels) {
        if (!isPanelInActiveDocument(panel)) {
            panel.classList.remove("panel-search-hidden");

            if (panel.dataset.searchLockOpen === "true") {
                clearSearchOpenState(panel);
            }

            continue;
        }

        const header = panel.querySelector(".panel-header");
        const commentItems = panel.querySelectorAll(".comment-item");
        const headerMatches = !query || getSearchableText(header).includes(query);
        let hasMatchingComment = false;

        if (commentItems.length > 0) {
            freezePanelHeight(panel);
        }

        for (const commentItem of commentItems) {
            let searchVisible = true;

            if (searchComments) {
                searchVisible = isCommentCollectionVisible(commentItem) &&
                    getSearchableText(commentItem).includes(query);
            }

            commentItem.dataset.searchVisible = String(searchVisible);

            if (searchComments && searchVisible) {
                hasMatchingComment = true;
            }

            applyCommentVisibility(commentItem);
        }

        syncCommentSpacing(panel);

        const matches = !query || headerMatches || hasMatchingComment;
        panel.classList.toggle("panel-search-hidden", !matches);

        if (searchComments && hasMatchingComment) {
            panel.dataset.searchLockOpen = "true";

            if (!panel.classList.contains("open")) {
                panel.dataset.searchOpenedByFilter = "true";
                openPanel(panel);
            } else {
                updatePanelHeight(panel);
            }
            continue;
        }

        if (panel.dataset.searchLockOpen === "true") {
            clearSearchOpenState(panel);
        }

        if (panel.classList.contains("open")) {
            updatePanelHeight(panel);
        }
    }

}

function syncCollectionVisibility({ persist = true } = {}) {
    const enabledCollections = new Set(
        Array.from(collectionToggles)
            .filter((toggle) => toggle.checked)
            .map((toggle) => toggle.value),
    );

    for (const panel of panels) {
        const header = panel.querySelector(".panel-header");
        const commentItems = panel.querySelectorAll(".comment-item");
        const hasComment = commentItems.length > 0;

        if (!hasComment || !header) {
            continue;
        }

        freezePanelHeight(panel);
        let hasVisibleComment = false;

        for (const commentItem of commentItems) {
            const isEnabled = enabledCollections.has(commentItem.dataset.collection);

            commentItem.dataset.collectionVisible = String(isEnabled);
            applyCommentVisibility(commentItem);

            if (isEnabled) {
                hasVisibleComment = true;
            }
        }

        syncCommentSpacing(panel);

        panel.dataset.hasVisibleComments = String(hasVisibleComment);
        panel.classList.toggle("panel-has-visible-comments", hasVisibleComment);
        panel.classList.remove("comment-disabled");

        if (!hasVisibleComment) {
            closePanel(panel);
            continue;
        }

        updatePanelHeight(panel);
    }

    if (persist) {
        persistCollections();
        persistOpenPanels();
    }

    syncSearchResults();
}

function restoreCollections() {
    const storedCollections = readStorage(COLLECTION_STORAGE_KEY, null);

    if (!Array.isArray(storedCollections)) {
        return;
    }

    const enabledCollections = new Set(storedCollections);

    for (const toggle of collectionToggles) {
        toggle.checked = enabledCollections.has(toggle.value);
    }
}

function restoreActiveDocuments() {
    const storedDocumentIds = readStorage(DOCUMENT_STORAGE_KEY, null);

    if (!Array.isArray(storedDocumentIds)) {
        return;
    }

    const activeDocumentIds = new Set(storedDocumentIds.map(String));

    for (const toggle of documentToggles) {
        setDocumentButtonState(
            toggle,
            activeDocumentIds.has(toggle.dataset.documentToggle),
        );
    }
}

function restoreOpenPanels() {
    const storedPanelIds = readStorage(PANEL_STORAGE_KEY, []);

    if (!Array.isArray(storedPanelIds)) {
        return;
    }

    const openPanelIds = new Set(storedPanelIds.map(String));

    for (const panel of panels) {
        if (!openPanelIds.has(panel.dataset.panelId)) {
            continue;
        }

        const header = panel.querySelector(".panel-header");

        if (!header || isPanelHeaderDisabled(header) || panel.dataset.hasVisibleComments === "false") {
            continue;
        }

        restorePanel(panel);
    }
}

for (const panel of panels) {
    const header = panel.querySelector(".panel-header");
    const collapse = panel.querySelector(".panel-collapse");

    if (!header || !collapse) {
        continue;
    }

    const togglePanelFromHeader = () => {
        if (isPanelHeaderDisabled(header)) {
            return;
        }

        if (panel.dataset.searchLockOpen === "true") {
            return;
        }

        if (panel.dataset.hasVisibleComments === "false") {
            return;
        }

        if (hasSelectionWithin(header)) {
            return;
        }

        const isOpen = panel.classList.contains("open");

        if (isOpen) {
            closePanel(panel);
            persistOpenPanels();
        } else {
            openPanel(panel);
            persistOpenPanels();
        }
    };

    header.addEventListener("click", togglePanelFromHeader);

    header.addEventListener("keydown", (event) => {
        if (event.key !== "Enter" && event.key !== " ") {
            return;
        }

        event.preventDefault();
        togglePanelFromHeader();
    });
}

window.addEventListener("resize", () => {
    updateMenuPush();

    for (const panel of panels) {
        if (panel.classList.contains("open")) {
            updatePanelHeight(panel);
        }
    }
});

if (menuToggle) {
    menuToggle.addEventListener("click", () => {
        const isOpen = menuToggle.getAttribute("aria-expanded") === "true";
        setMenuOpen(!isOpen);
    });
}

if (backdrop) {
    backdrop.addEventListener("click", () => {
        setMenuOpen(false);
    });
}

for (const toggle of collectionToggles) {
    toggle.addEventListener("change", syncCollectionVisibility);
}

for (const toggle of documentToggles) {
    toggle.addEventListener("click", () => {
        const isActive = toggle.getAttribute("aria-pressed") === "true";

        setDocumentButtonState(toggle, !isActive);
        syncDocumentVisibility();
    });
}

if (disableAnimationsToggle) {
    disableAnimationsToggle.addEventListener("change", () => {
        setDisplayPreference(
            disableAnimationsToggle,
            "animations-disabled",
            DISABLE_ANIMATIONS_STORAGE_KEY,
            disableAnimationsToggle.checked,
        );
    });
}

if (simpleGraphicsToggle) {
    simpleGraphicsToggle.addEventListener("change", () => {
        setDisplayPreference(
            simpleGraphicsToggle,
            "simple-graphics",
            SIMPLE_GRAPHICS_STORAGE_KEY,
            simpleGraphicsToggle.checked,
        );
    });
}

if (searchInput) {
    searchInput.addEventListener("input", syncSearchResults);
}

if (searchCommentsToggle) {
    searchCommentsToggle.addEventListener("change", syncSearchResults);
}

restoreDisplayPreferences();
restoreCollections();
restoreActiveDocuments();
syncDocumentVisibility({ persist: false, animate: false });
syncCollectionVisibility({ persist: false });
restoreOpenPanels();
syncSearchResults();
updateMenuPush();
