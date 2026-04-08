const panels = document.querySelectorAll(".panel");
const menuToggle = document.querySelector("#menu-toggle");
const menu = document.querySelector("#collection-menu");
const backdrop = document.querySelector("#menu-backdrop");
const collectionToggles = document.querySelectorAll(".collection-toggle");
const searchInput = document.querySelector("#search-input");
const COLLECTION_STORAGE_KEY = "catena:collections";
const PANEL_STORAGE_KEY = "catena:open-panels";
const BACKDROP_FADE_MS = 220;
const highlightTargets = document.querySelectorAll(".panel-header, .comment-meta, .comment-text");
const activeSearchAnnotations = [];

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

function escapeRegExp(text) {
    return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function getOpenPanelIds() {
    return Array.from(panels)
        .filter((panel) => panel.classList.contains("open"))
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

    panel.classList.add("open");

    if (header) {
        header.setAttribute("aria-expanded", "true");
    }

    updatePanelHeight(panel);
    renderSearchAnnotations();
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

function clearSearchAnnotations() {
    while (activeSearchAnnotations.length > 0) {
        const annotation = activeSearchAnnotations.pop();

        try {
            annotation?.remove?.();
        } catch {
            annotation?.hide?.();
        }
    }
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
        highlight.className = "search-hit";
        highlight.textContent = matchText;
        fragment.append(highlight);

        lastIndex = matchIndex + matchText.length;
    }

    fragment.append(document.createTextNode(originalText.slice(lastIndex)));
    element.replaceChildren(fragment);
}

function applySearchHighlights(query) {
    for (const target of highlightTargets) {
        applyHighlight(target, query);
    }
}

function renderSearchAnnotations() {
    clearSearchAnnotations();

    const annotate = window.RoughNotation?.annotate;
    const query = (searchInput?.value || "").trim();

    if (!query || typeof annotate !== "function") {
        return;
    }

    const visibleHits = document.querySelectorAll(".panel:not(.panel-search-hidden) .search-hit");

    for (const hit of visibleHits) {
        const annotation = annotate(hit, {
            type: "underline",
            color: "#f0c44e",
            multiline: true,
            animate: false,
            strokeWidth: 1.8,
            padding: [0, 1, 1, 1],
        });

        annotation.show();
        activeSearchAnnotations.push(annotation);
    }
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

    renderSearchAnnotations();
}

function closePanel(panel) {
    const header = panel.querySelector(".panel-header");
    const collapse = panel.querySelector(".panel-collapse");

    panel.classList.remove("open");

    if (header) {
        header.setAttribute("aria-expanded", "false");
    }

    if (collapse) {
        collapse.style.maxHeight = "0px";
    }

    renderSearchAnnotations();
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

function freezePanelHeight(panel) {
    const collapse = panel.querySelector(".panel-collapse");

    if (!collapse || !panel.classList.contains("open")) {
        return;
    }

    collapse.style.maxHeight = `${collapse.scrollHeight}px`;
}

function syncCommentSpacing(panel, enabledCollections) {
    const commentItems = panel.querySelectorAll(".comment-item");
    let seenVisibleComment = false;

    for (const commentItem of commentItems) {
        commentItem.classList.remove("comment-spaced");

        if (!enabledCollections.has(commentItem.dataset.collection)) {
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

    menuToggle.setAttribute("aria-expanded", String(isOpen));
    menu.setAttribute("aria-hidden", String(!isOpen));
    menu.classList.toggle("open", isOpen);
    document.body.classList.toggle("menu-open", isOpen);

    if (isOpen) {
        if (backdrop._hideTimer) {
            window.clearTimeout(backdrop._hideTimer);
            backdrop._hideTimer = null;
        }

        backdrop.hidden = false;
        void backdrop.offsetHeight;
        backdrop.classList.add("open");
        return;
    }

    backdrop.classList.remove("open");
    backdrop._hideTimer = window.setTimeout(() => {
        backdrop.hidden = true;
        backdrop._hideTimer = null;
    }, BACKDROP_FADE_MS);
}

function getPanelSearchText(panel) {
    const header = panel.querySelector(".panel-header");
    const visibleCommentItems = panel.querySelectorAll(".comment-item:not(.comment-hidden)");
    const parts = [];

    if (header) {
        parts.push(header.textContent || "");
    }

    for (const commentItem of visibleCommentItems) {
        parts.push(commentItem.textContent || "");
    }

    return parts.join(" ").toLocaleLowerCase();
}

function syncSearchResults() {
    const query = (searchInput?.value || "").trim().toLocaleLowerCase();

    clearSearchAnnotations();
    applySearchHighlights(query);

    for (const panel of panels) {
        const matches = !query || getPanelSearchText(panel).includes(query);
        panel.classList.toggle("panel-search-hidden", !matches);
    }

    renderSearchAnnotations();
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
        syncCommentSpacing(panel, enabledCollections);

        let hasVisibleComment = false;

        for (const commentItem of commentItems) {
            const isEnabled = enabledCollections.has(commentItem.dataset.collection);

            if (isEnabled) {
                showCommentItem(commentItem);
                hasVisibleComment = true;
            } else {
                hideCommentItem(commentItem);
            }
        }

        header.disabled = false;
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

        if (!header || header.disabled || panel.dataset.hasVisibleComments === "false") {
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

    header.addEventListener("click", () => {
        if (header.disabled) {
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
    });
}

window.addEventListener("resize", () => {
    for (const panel of panels) {
        if (panel.classList.contains("open")) {
            updatePanelHeight(panel);
        }
    }

    renderSearchAnnotations();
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

if (searchInput) {
    searchInput.addEventListener("input", syncSearchResults);
}

restoreCollections();
syncCollectionVisibility({ persist: false });
restoreOpenPanels();
syncSearchResults();
