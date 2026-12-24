const panels = document.querySelectorAll(".panel");
const moduleToggles = document.querySelectorAll(".module-toggle");
const moduleWindows = document.querySelectorAll(".module-window");
const moduleCollections = document.querySelectorAll(".module-collections");
const documentToggleLists = document.querySelectorAll(".document-toggle-list");
const documentPanels = document.querySelectorAll(".document-panel");
const documentToggles = document.querySelectorAll(".document-toggle");
const emptyDocumentsMessages = document.querySelectorAll(".empty-documents-message[data-module-empty]");
const themeStylesheet = document.querySelector("#theme-stylesheet");
const menuToggle = document.querySelector("#menu-toggle");
const menu = document.querySelector("#collection-menu");
const backdrop = document.querySelector("#menu-backdrop");
const container = document.querySelector(".container");
const collectionToggles = document.querySelectorAll(".collection-toggle");
const searchInput = document.querySelector("#search-input");
const searchCommentsToggle = document.querySelector(".search-scope-toggle input[type='checkbox']");
const yearFilters = document.querySelectorAll(".digesto-year-filter");
const disableAnimationsToggle = document.querySelector("#disable-animations-toggle");
const simpleGraphicsToggle = document.querySelector("#simple-graphics-toggle");
const nightModeToggle = document.querySelector("#night-mode-toggle");
const MODULE_STORAGE_KEY = "catena:active-module";
const COLLECTION_STORAGE_KEY = "catena:collections";
const DOCUMENT_STORAGE_KEY = "catena:active-documents";
const DOCUMENT_ORDER_STORAGE_KEY = "catena:document-order";
const PANEL_STORAGE_KEY = "catena:open-panels";
const YEAR_FILTER_STORAGE_KEY = "catena:year-filter";
const DISABLE_ANIMATIONS_STORAGE_KEY = "catena:disable-animations";
const SIMPLE_GRAPHICS_STORAGE_KEY = "catena:simple-graphics";
const NIGHT_MODE_STORAGE_KEY = "catena:night-mode";
const MENU_OPEN_MS = 300;
const MENU_CLOSE_MS = 400;
const DOCUMENT_PANEL_ANIMATION_MS = 420;
const DOCUMENT_REORDER_ANIMATION_MS = 1500;
const DOCUMENT_PANEL_REORDER_MS = DOCUMENT_REORDER_ANIMATION_MS;
const DOCUMENT_TOGGLE_REORDER_MS = DOCUMENT_REORDER_ANIMATION_MS;
const DOCUMENT_TOGGLE_DRAG_THRESHOLD = 6;
const SEARCH_RESULTS_PER_FRAME = 10;
const SEARCH_WORK_BUDGET_MS = 8;
const SEARCH_RESULTS_PAGE_SIZE = 100;
const DIGESTO_INITIAL_PAGE_SIZE = 100;
const SEARCH_INPUT_DEBOUNCE_MS = 450;
let draggedDocumentToggle = null;
let documentToggleDragState = null;
let suppressDocumentToggleClick = false;
const searchIndexes = new WeakMap();
const panelTree = new Map();
const panelsByDocument = new Map();
let activeSearchRunId = 0;
let renderedSearchQuery = "";
let queuedSearchFrame = null;
let searchInputDebounceTimer = null;
let loadNextSearchPage = null;
const searchMoreButton = document.createElement("button");
searchMoreButton.id = "search-more-results";
searchMoreButton.type = "button";
searchMoreButton.className = "document-toggle paper";
searchMoreButton.textContent = "Mostrar mais resultados";
searchMoreButton.hidden = true;
searchMoreButton.addEventListener("click", () => loadNextSearchPage?.());
const searchPageObserver = typeof IntersectionObserver !== "undefined"
    ? new IntersectionObserver((entries) => {
        if (entries.some((entry) => entry.isIntersecting)) maybeLoadMoreSearchResults();
    }, { rootMargin: "300px" })
    : null;

function maybeLoadMoreSearchResults() {
    if (!loadNextSearchPage || searchMoreButton.hidden || searchMoreButton.disabled) return;
    const bounds = searchMoreButton.getBoundingClientRect();
    if (bounds.bottom > 0 && bounds.top <= window.innerHeight + 300) loadNextSearchPage();
}

function cancelSearchPagination() {
    loadNextSearchPage = null;
    searchMoreButton.hidden = true;
    searchPageObserver?.disconnect();
}

window.addEventListener("scroll", maybeLoadMoreSearchResults, { passive: true });
const panelBodyObserver = typeof ResizeObserver !== "undefined"
    ? new ResizeObserver((entries) => {
        for (const entry of entries) {
            const panel = entry.target.closest(".panel");

            if (!panel || !panel.classList.contains("open")) {
                continue;
            }

            updatePanelHeight(panel);
        }
    })
    : null;

document.documentElement.style.setProperty(
    "--document-reorder-duration",
    `${DOCUMENT_REORDER_ANIMATION_MS}ms`,
);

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

function cancelSearchInputDebounce() {
    if (searchInputDebounceTimer === null) {
        return;
    }

    window.clearTimeout(searchInputDebounceTimer);
    searchInputDebounceTimer = null;
}

function scheduleSearchResultsFromInput() {
    cancelSearchInputDebounce();
    activeSearchRunId += 1;
    cancelQueuedSearchFrame();
    cancelSearchPagination();
    searchInputDebounceTimer = window.setTimeout(() => {
        searchInputDebounceTimer = null;
        syncSearchResults();
    }, SEARCH_INPUT_DEBOUNCE_MS);
}

function flushSearchResultsFromInput() {
    if (searchInputDebounceTimer === null) {
        return;
    }

    cancelSearchInputDebounce();
    syncSearchResults();
}

function getActiveModuleId() {
    const activeToggle = Array.from(moduleToggles).find(
        (toggle) => toggle.getAttribute("aria-pressed") === "true",
    );

    return activeToggle?.dataset.moduleToggle ?? moduleToggles[0]?.dataset.moduleToggle ?? "";
}

function getScopedStorageKey(key, moduleId = getActiveModuleId()) {
    return moduleId ? `${key}:${moduleId}` : key;
}

function isAnimationsDisabled() {
    return document.body.classList.contains("animations-disabled") ||
        document.body.classList.contains("search-updating");
}

function syncThemeStylesheet() {
    if (!themeStylesheet) {
        return;
    }

    const isSimple = simpleGraphicsToggle?.checked ?? false;
    const isDark = nightModeToggle?.checked ?? false;
    let stylesheetUrl = themeStylesheet.dataset.styleLight;

    if (isDark && isSimple) {
        stylesheetUrl = themeStylesheet.dataset.styleDarkSimple;
    } else if (isDark) {
        stylesheetUrl = themeStylesheet.dataset.styleDark;
    } else if (isSimple) {
        stylesheetUrl = themeStylesheet.dataset.styleLightSimple;
    }

    if (stylesheetUrl && themeStylesheet.getAttribute("href") !== stylesheetUrl) {
        themeStylesheet.setAttribute("href", stylesheetUrl);
    }
}

function setDisplayPreference(button, bodyClass, storageKey, isActive, { persist = true } = {}) {
    setPressedButtonState(button, isActive);
    document.body.classList.toggle(bodyClass, isActive);
    syncThemeStylesheet();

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
    setDisplayPreference(
        nightModeToggle,
        "night-mode",
        NIGHT_MODE_STORAGE_KEY,
        readStorage(NIGHT_MODE_STORAGE_KEY, false) === true,
        { persist: false },
    );
    syncThemeStylesheet();
}

function getActiveDocumentIds() {
    return getDocumentTogglesInDomOrder()
        .filter((toggle) => toggle.getAttribute("aria-pressed") === "true")
        .map((toggle) => toggle.dataset.documentToggle)
        .filter(Boolean);
}

function getDocumentToggleList(moduleId = getActiveModuleId()) {
    return Array.from(documentToggleLists).find(
        (toggleList) => toggleList.dataset.module === moduleId,
    );
}

function getDocumentTogglesInDomOrder(moduleId = getActiveModuleId()) {
    const documentToggleList = getDocumentToggleList(moduleId);

    if (!documentToggleList) {
        return Array.from(documentToggles).filter((toggle) => toggle.dataset.module === moduleId);
    }

    return Array.from(documentToggleList.querySelectorAll(".document-toggle"));
}

function getDocumentPanelById(documentId) {
    return Array.from(documentPanels).find(
        (documentPanel) => documentPanel.dataset.documentId === documentId,
    );
}

function getDocumentOrder() {
    return getDocumentTogglesInDomOrder()
        .map((toggle) => toggle.dataset.documentToggle)
        .filter(Boolean);
}

function persistDocumentOrder() {
    writeStorage(getScopedStorageKey(DOCUMENT_ORDER_STORAGE_KEY), getDocumentOrder());
}

function getDocumentToggleRects() {
    return new Map(
        getDocumentTogglesInDomOrder().map((toggle) => [
            toggle,
            toggle.getBoundingClientRect(),
        ]),
    );
}

function animateDocumentToggleReorder(previousRects) {
    if (isAnimationsDisabled()) {
        return;
    }

    for (const toggle of getDocumentTogglesInDomOrder()) {
        const previousRect = previousRects.get(toggle);

        if (!previousRect) {
            continue;
        }

        const nextRect = toggle.getBoundingClientRect();
        const deltaX = previousRect.left - nextRect.left;
        const deltaY = previousRect.top - nextRect.top;

        if (!deltaX && !deltaY) {
            continue;
        }

        if (toggle._reorderTimer) {
            window.clearTimeout(toggle._reorderTimer);
        }

        toggle.classList.add("document-toggle-reordering");
        toggle.style.transition = "none";
        toggle.style.transform = `translate(${deltaX}px, ${deltaY}px)`;
        void toggle.offsetHeight;
        toggle.style.transition = "";
        toggle.style.transform = "";

        toggle._reorderTimer = window.setTimeout(() => {
            toggle.classList.remove("document-toggle-reordering");
            toggle._reorderTimer = null;
        }, DOCUMENT_TOGGLE_REORDER_MS);
    }
}

function getVisibleDocumentPanelsForReorder() {
    return Array.from(documentPanels).filter(
        (documentPanel) =>
            documentPanel.dataset.module === getActiveModuleId() &&
            !documentPanel.hidden &&
            documentPanel.classList.contains("document-active"),
    );
}

function getDocumentPanelRects() {
    return new Map(
        getVisibleDocumentPanelsForReorder().map((documentPanel) => [
            documentPanel,
            documentPanel.getBoundingClientRect(),
        ]),
    );
}

function animateDocumentPanelReorder(previousRects) {
    if (isAnimationsDisabled()) {
        return;
    }

    for (const documentPanel of getVisibleDocumentPanelsForReorder()) {
        const previousRect = previousRects.get(documentPanel);

        if (!previousRect) {
            continue;
        }

        const nextRect = documentPanel.getBoundingClientRect();
        const deltaX = previousRect.left - nextRect.left;
        const deltaY = previousRect.top - nextRect.top;

        if (!deltaX && !deltaY) {
            continue;
        }

        if (documentPanel._reorderTimer) {
            window.clearTimeout(documentPanel._reorderTimer);
        }

        documentPanel.classList.add("document-panel-reordering");
        documentPanel.style.transition = "none";
        documentPanel.style.transform = `translate(${deltaX}px, ${deltaY}px)`;
        void documentPanel.offsetHeight;
        documentPanel.style.transition = "";
        documentPanel.style.transform = "";

        documentPanel._reorderTimer = window.setTimeout(() => {
            documentPanel.classList.remove("document-panel-reordering");
            documentPanel._reorderTimer = null;
        }, DOCUMENT_PANEL_REORDER_MS);
    }
}

function syncDocumentPanelOrder({ animate = false } = {}) {
    const documentGrid = Array.from(document.querySelectorAll(".documents-grid")).find(
        (grid) => grid.dataset.moduleDocuments === getActiveModuleId(),
    );

    if (!documentGrid) {
        return;
    }

    const previousRects = animate ? getDocumentPanelRects() : null;

    for (const documentId of getDocumentOrder()) {
        const documentPanel = getDocumentPanelById(documentId);

        if (documentPanel) {
            documentGrid.appendChild(documentPanel);
        }
    }

    if (previousRects) {
        animateDocumentPanelReorder(previousRects);
    }
}

function restoreDocumentOrder() {
    for (const documentToggleList of documentToggleLists) {
        const moduleId = documentToggleList.dataset.module;
        const storedDocumentOrder = readStorage(getScopedStorageKey(DOCUMENT_ORDER_STORAGE_KEY, moduleId), null);

        if (!Array.isArray(storedDocumentOrder)) {
            continue;
        }

        const togglesById = new Map(
            Array.from(documentToggleList.querySelectorAll(".document-toggle")).map((toggle) => [
                toggle.dataset.documentToggle,
                toggle,
            ]),
        );
        const restoredIds = new Set();

        for (const documentId of storedDocumentOrder) {
            const toggle = togglesById.get(String(documentId));

            if (!toggle) {
                continue;
            }

            documentToggleList.appendChild(toggle);
            restoredIds.add(toggle.dataset.documentToggle);
        }

        for (const toggle of togglesById.values()) {
            if (!restoredIds.has(toggle.dataset.documentToggle)) {
                documentToggleList.appendChild(toggle);
            }
        }
    }

    syncDocumentPanelOrder();
}

function ensureActiveDocumentSelection() {
    const activeDocumentIds = getActiveDocumentIds();
    const activeDocumentToggles = getDocumentTogglesInDomOrder();

    if (activeDocumentIds.length > 0 || activeDocumentToggles.length === 0) {
        return activeDocumentIds;
    }

    const firstDocumentWithComments = activeDocumentToggles.find((toggle) => {
        const documentPanel = getDocumentPanelById(toggle.dataset.documentToggle);
        return documentPanel?.querySelectorAll(".comment-item").length > 0;
    });

    setDocumentButtonState(firstDocumentWithComments ?? activeDocumentToggles[0], true);
    return getActiveDocumentIds();
}

function setDocumentButtonState(toggle, isActive) {
    toggle.classList.toggle("active", isActive);
    toggle.setAttribute("aria-pressed", String(isActive));
}

function isPanelHeaderDisabled(header) {
    if (!header) {
        return true;
    }

    const panel = header.closest(".panel");
    if (!panel) {
        return true;
    }

    return header.getAttribute("aria-disabled") === "true" && !panelHasChildPanels(panel);
}

function isDocumentActive(documentPanel) {
    return Boolean(
        documentPanel &&
        documentPanel.dataset.module === getActiveModuleId() &&
        documentPanel.classList.contains("document-active") &&
        !documentPanel.hidden,
    );
}

function persistActiveDocuments() {
    writeStorage(getScopedStorageKey(DOCUMENT_STORAGE_KEY), getActiveDocumentIds());
}

function clearDocumentVisibilityTimer(documentPanel) {
    if (!documentPanel._visibilityTimer) {
        return;
    }

    window.clearTimeout(documentPanel._visibilityTimer);
    documentPanel._visibilityTimer = null;
}

function updateDocumentGridColumns() {
    for (const documentGrid of document.querySelectorAll(".documents-grid")) {
        const moduleId = documentGrid.dataset.moduleDocuments;
        const visibleDocumentCount = Array.from(documentPanels)
            .filter((documentPanel) => documentPanel.dataset.module === moduleId && !documentPanel.hidden)
            .length;

        documentGrid.style.setProperty(
            "--active-document-count",
            String(Math.max(1, visibleDocumentCount)),
        );
    }
}

function getNextDocumentToggleReference(toggle) {
    let sibling = toggle?.nextElementSibling ?? null;

    while (
        sibling &&
        (!sibling.classList.contains("document-toggle") || sibling === draggedDocumentToggle)
    ) {
        sibling = sibling.nextElementSibling;
    }

    return sibling;
}

function getCurrentDraggedDocumentToggleReference() {
    let sibling = draggedDocumentToggle?.nextElementSibling ?? null;

    while (sibling && !sibling.classList.contains("document-toggle")) {
        sibling = sibling.nextElementSibling;
    }

    return sibling;
}

function getDocumentToggleRows(placementItems) {
    const rows = [];

    for (const item of placementItems) {
        let row = rows.find(
            (existingRow) =>
                Math.abs(existingRow.centerY - item.centerY) <=
                Math.max(8, item.rect.height / 2),
        );

        if (!row) {
            row = {
                top: item.rect.top,
                bottom: item.rect.bottom,
                centerY: item.centerY,
                items: [],
            };
            rows.push(row);
        }

        row.items.push(item);
        row.top = Math.min(row.top, item.rect.top);
        row.bottom = Math.max(row.bottom, item.rect.bottom);
        row.centerY = (row.top + row.bottom) / 2;
    }

    return rows.sort((firstRow, secondRow) => firstRow.top - secondRow.top);
}

function getDocumentToggleInsertionReference(event) {
    const placementItems = getDocumentTogglesInDomOrder()
        .filter((toggle) => toggle !== draggedDocumentToggle)
        .map((toggle) => {
            const rect = toggle.getBoundingClientRect();

            return {
                toggle,
                rect,
                centerY: rect.top + rect.height / 2,
            };
        })
        .filter(({ rect }) => rect.width > 0 && rect.height > 0);

    if (placementItems.length === 0) {
        return null;
    }

    const rows = getDocumentToggleRows(placementItems);
    const selectedRow =
        rows.find((row) => event.clientY >= row.top - 8 && event.clientY <= row.bottom + 8) ??
        rows.reduce((closest, row) => {
            const offset = Math.abs(event.clientY - row.centerY);

            if (!closest || offset < closest.offset) {
                return { row, offset };
            }

            return closest;
        }, null)?.row;

    if (!selectedRow) {
        return null;
    }

    const rowItems = [...selectedRow.items].sort(
        (firstItem, secondItem) => firstItem.rect.left - secondItem.rect.left,
    );

    for (const item of rowItems) {
        if (event.clientX < item.rect.left + item.rect.width / 2) {
            return item.toggle;
        }
    }

    return getNextDocumentToggleReference(rowItems[rowItems.length - 1]?.toggle);
}

function moveDraggedDocumentToggle(event) {
    const documentToggleList = getDocumentToggleList(draggedDocumentToggle?.dataset.module);

    if (!documentToggleList || !draggedDocumentToggle) {
        return;
    }

    const referenceToggle = getDocumentToggleInsertionReference(event);

    if (
        referenceToggle === draggedDocumentToggle ||
        referenceToggle === getCurrentDraggedDocumentToggleReference()
    ) {
        return;
    }

    const previousOrder = getDocumentOrder().join("\u001F");
    const previousToggleRects = getDocumentToggleRects();

    documentToggleList.insertBefore(draggedDocumentToggle, referenceToggle);

    if (getDocumentOrder().join("\u001F") === previousOrder) {
        return;
    }

    animateDocumentToggleReorder(previousToggleRects);
    syncDocumentPanelOrder({ animate: true });
    updateDocumentGridColumns();
}

function updateDocumentToggleDragClone(event) {
    if (!documentToggleDragState?.clone) {
        return;
    }

    documentToggleDragState.clone.style.transform = `translate3d(${
        event.clientX - documentToggleDragState.offsetX
    }px, ${event.clientY - documentToggleDragState.offsetY}px, 0)`;
}

function beginDocumentToggleDrag(event) {
    if (!documentToggleDragState || documentToggleDragState.isDragging) {
        return;
    }

    const { toggle } = documentToggleDragState;
    const toggleRect = toggle.getBoundingClientRect();
    const clone = toggle.cloneNode(true);

    clone.removeAttribute("id");
    clone.setAttribute("aria-hidden", "true");
    clone.classList.add("document-toggle-drag-clone");
    clone.style.width = `${toggleRect.width}px`;
    clone.style.height = `${toggleRect.height}px`;
    document.body.appendChild(clone);

    documentToggleDragState = {
        ...documentToggleDragState,
        clone,
        isDragging: true,
        offsetX: event.clientX - toggleRect.left,
        offsetY: event.clientY - toggleRect.top,
    };

    draggedDocumentToggle = toggle;
    suppressDocumentToggleClick = true;
    toggle.classList.add("document-toggle-dragging");
    getDocumentPanelById(toggle.dataset.documentToggle)?.classList.add("document-panel-floating");
    getDocumentToggleList(toggle.dataset.module)?.classList.add("document-toggle-list-dragging");
    updateDocumentToggleDragClone(event);
}

function clearDocumentTogglePointerListeners() {
    window.removeEventListener("pointermove", handleDocumentTogglePointerMove);
    window.removeEventListener("pointerup", handleDocumentTogglePointerEnd);
    window.removeEventListener("pointercancel", handleDocumentTogglePointerEnd);
    window.removeEventListener("blur", cancelDocumentTogglePointerDrag);
}

function finishDocumentTogglePointerDrag(event) {
    if (!documentToggleDragState) {
        return;
    }

    const { toggle, clone, isDragging, pointerId } = documentToggleDragState;

    if (isDragging && event) {
        moveDraggedDocumentToggle(event);
    }

    clone?.remove();
    if (typeof toggle.releasePointerCapture === "function" && toggle.hasPointerCapture?.(pointerId)) {
        toggle.releasePointerCapture(pointerId);
    }

    toggle.classList.remove("document-toggle-dragging");
    getDocumentPanelById(toggle.dataset.documentToggle)?.classList.remove("document-panel-floating");
    getDocumentToggleList(toggle.dataset.module)?.classList.remove("document-toggle-list-dragging");

    if (isDragging) {
        persistDocumentOrder();
    }

    draggedDocumentToggle = null;
    documentToggleDragState = null;
    clearDocumentTogglePointerListeners();

    if (isDragging) {
        window.setTimeout(() => {
            suppressDocumentToggleClick = false;
        }, 0);
    }
}

function handleDocumentTogglePointerMove(event) {
    if (!documentToggleDragState || event.pointerId !== documentToggleDragState.pointerId) {
        return;
    }

    if (!documentToggleDragState.isDragging) {
        const deltaX = event.clientX - documentToggleDragState.startX;
        const deltaY = event.clientY - documentToggleDragState.startY;

        if (Math.hypot(deltaX, deltaY) < DOCUMENT_TOGGLE_DRAG_THRESHOLD) {
            return;
        }

        beginDocumentToggleDrag(event);
    }

    event.preventDefault();
    updateDocumentToggleDragClone(event);
    moveDraggedDocumentToggle(event);
}

function handleDocumentTogglePointerEnd(event) {
    if (!documentToggleDragState || event.pointerId !== documentToggleDragState.pointerId) {
        return;
    }

    finishDocumentTogglePointerDrag(event);
}

function cancelDocumentTogglePointerDrag() {
    finishDocumentTogglePointerDrag(null);
}

function prepareDocumentTogglePointerDrag(event, toggle) {
    const documentToggleList = getDocumentToggleList(toggle.dataset.module);

    if (!documentToggleList || event.button !== 0 || documentToggleDragState) {
        return;
    }

    documentToggleDragState = {
        toggle,
        pointerId: event.pointerId,
        startX: event.clientX,
        startY: event.clientY,
        isDragging: false,
        clone: null,
        offsetX: 0,
        offsetY: 0,
    };

    if (typeof toggle.setPointerCapture === "function") {
        toggle.setPointerCapture(event.pointerId);
    }

    window.addEventListener("pointermove", handleDocumentTogglePointerMove, { passive: false });
    window.addEventListener("pointerup", handleDocumentTogglePointerEnd);
    window.addEventListener("pointercancel", handleDocumentTogglePointerEnd);
    window.addEventListener("blur", cancelDocumentTogglePointerDrag);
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

function syncDocumentVisibility({ persist = true, animate = true, search = true } = {}) {
    const activeModuleId = getActiveModuleId();
    const activeDocumentIds = new Set(ensureActiveDocumentSelection());

    for (const documentPanel of documentPanels) {
        if (documentPanel.dataset.module !== activeModuleId) {
            continue;
        }

        const isActive = activeDocumentIds.has(documentPanel.dataset.documentId);

        if (isActive) {
            showDocumentPanel(documentPanel, { animate });
        } else {
            hideDocumentPanel(documentPanel, { animate });
        }
    }

    updateDocumentGridColumns();

    for (const emptyDocumentsMessage of emptyDocumentsMessages) {
        emptyDocumentsMessage.hidden =
            emptyDocumentsMessage.dataset.moduleEmpty !== activeModuleId || activeDocumentIds.size > 0;
    }

    if (persist) {
        persistActiveDocuments();
    }

    if (search) syncSearchResults();
}

function updateMenuPush() {
    if (!container) {
        return;
    }

    const { right } = container.getBoundingClientRect();
    const shift = Math.max(0, window.innerWidth - right);

    document.body.style.setProperty("--menu-open-shift", `${shift}px`);
}

function getElementMatches(element, query) {
    if (!element) return [];
    if (!searchIndexes.has(element)) {
        searchIndexes.set(element, CatenaSearch.createIndex(getOriginalText(element)));
    }
    return CatenaSearch.findMatches(searchIndexes.get(element), query);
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
        .filter((toggle) => toggle.dataset.module === getActiveModuleId())
        .filter((toggle) => toggle.checked)
        .map((toggle) => toggle.value);

    writeStorage(getScopedStorageKey(COLLECTION_STORAGE_KEY), enabledCollections);
}

async function copyTextToClipboard(text) {
    if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
        return;
    }

    const textarea = document.createElement("textarea");
    textarea.value = text;
    textarea.setAttribute("readonly", "");
    textarea.style.position = "fixed";
    textarea.style.top = "-1000px";
    textarea.style.left = "-1000px";
    document.body.appendChild(textarea);
    textarea.select();
    document.execCommand("copy");
    textarea.remove();
}

function getPanelCopyText(panel) {
    const header = panel.querySelector(".panel-header");

    return header?.dataset.originalText ?? header?.textContent ?? "";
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

function renderInlineMarkdownToElement(element, text) {
    const fragment = document.createDocumentFragment();
    const regex = /(\*\*|__|~~)(.+?)\1/gs;
    const tagNames = {
        "**": "strong",
        "__": "em",
        "~~": "s",
    };
    let lastIndex = 0;

    for (const match of text.matchAll(regex)) {
        const matchIndex = match.index ?? 0;
        const marker = match[1];
        const tag = document.createElement(tagNames[marker]);

        fragment.append(document.createTextNode(text.slice(lastIndex, matchIndex)));
        tag.textContent = match[2];
        fragment.append(tag);
        lastIndex = matchIndex + match[0].length;
    }

    fragment.append(document.createTextNode(text.slice(lastIndex)));
    element.replaceChildren(fragment);
}

function highlightTextNodes(element, query) {
    const matches = CatenaSearch.findMatches(CatenaSearch.createIndex(element.textContent), query);
    const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
    const nodes = [];
    let offset = 0;
    while (walker.nextNode()) {
        const node = walker.currentNode;
        nodes.push({ node, start: offset });
        offset += node.nodeValue.length;
    }
    for (const { node, start } of nodes) {
        const text = node.nodeValue;
        const ranges = matches.filter((match) => match.end > start && match.start < start + text.length);
        if (!ranges.length) continue;
        const fragment = document.createDocumentFragment();
        let cursor = 0;
        for (const match of ranges) {
            const from = Math.max(0, match.start - start);
            const to = Math.min(text.length, match.end - start);
            fragment.append(document.createTextNode(text.slice(cursor, from)));
            const highlight = document.createElement("span");
            highlight.className = "search-underline";
            highlight.textContent = text.slice(from, to);
            fragment.append(highlight);
            cursor = to;
        }
        fragment.append(document.createTextNode(text.slice(cursor)));
        node.replaceWith(fragment);
    }
}

function replaceChangedContent(element, rendered) {
    if (element.innerHTML !== rendered.innerHTML) {
        element.replaceChildren(...rendered.childNodes);
    }
}

function applyHighlight(element, query) {
    rememberOriginalContent(element);
    const rendered = document.createElement("div");
    rendered.innerHTML = element.dataset.originalHtml;
    if (query) highlightTextNodes(rendered, query);
    replaceChangedContent(element, rendered);
}

function getOriginalText(element) {
    return element?.dataset.originalText ?? element?.textContent ?? "";
}

function getHeaderMarkdown(element) {
    return element?.dataset.headerMarkdown ?? "";
}

function rememberOriginalContent(element) {
    if (!element) {
        return;
    }

    if (!("originalText" in element.dataset)) {
        element.dataset.originalText = element.textContent ?? "";
    }

    if (!("originalHtml" in element.dataset)) {
        element.dataset.originalHtml = element.innerHTML ?? "";
    }
}

function appendTextRange(source, target, start, end) {
    const walker = document.createTreeWalker(source, NodeFilter.SHOW_TEXT);
    const range = document.createRange();
    let offset = 0;
    let started = false;
    while (walker.nextNode()) {
        const node = walker.currentNode;
        const nextOffset = offset + node.nodeValue.length;
        if (!started && start < nextOffset) {
            range.setStart(node, Math.max(0, start - offset));
            started = true;
        }
        if (started && end <= nextOffset) {
            range.setEnd(node, end - offset);
            let fragment = range.cloneContents();
            let ancestor = range.commonAncestorContainer;
            if (ancestor.nodeType === Node.TEXT_NODE) ancestor = ancestor.parentNode;
            while (ancestor !== source) {
                const wrapper = ancestor.cloneNode(false);
                wrapper.append(fragment);
                fragment = wrapper;
                ancestor = ancestor.parentNode;
            }
            target.append(fragment);
            return;
        }
        offset = nextOffset;
    }
}

function clearHeaderHeightAnimation(header) {
    if (!header?._heightAnimationTimer) return;
    window.clearTimeout(header._heightAnimationTimer);
    delete header._heightAnimationTimer;
    header.style.maxHeight = "";
    header.style.overflow = "";
    header.style.transition = "";
}

function animateHeaderHeight(header, updateContent) {
    clearHeaderHeightAnimation(header);
    if (!header || document.body.classList.contains("animations-disabled")) {
        updateContent();
        return;
    }

    const startHeight = header.getBoundingClientRect().height;
    header.style.overflow = "hidden";
    header.style.maxHeight = `${startHeight}px`;

    updateContent();

    const endHeight = header.scrollHeight;
    void header.offsetHeight;
    header.style.transition = "max-height 320ms cubic-bezier(0.22, 1.18, 0.36, 1)";
    header.style.maxHeight = `${endHeight}px`;

    header._heightAnimationTimer = window.setTimeout(() => clearHeaderHeightAnimation(header), 340);
}

function renderSearchHeader(header, query, shouldUseExcerpt, matches = getElementMatches(header, query)) {
    rememberOriginalContent(header);
    const rendered = document.createElement("div");
    rendered.innerHTML = header.dataset.originalHtml;
    let isExcerpt = false;
    const expanded = Boolean(query && header.dataset.searchExpanded === "true");

    if (shouldUseExcerpt) {
        const text = getOriginalText(header);
        const title = document.createElement("div");
        renderInlineMarkdownToElement(title, getHeaderMarkdown(header));
        const headerEnd = text.startsWith(title.textContent) ? title.textContent.length : 0;
        const ranges = CatenaSearch.excerptRanges(text, matches, { headerEnd });
        isExcerpt = ranges.length > 1 || ranges[0].start > 0 || ranges[0].end < text.length;
        if (isExcerpt && !expanded) {
            const source = rendered.cloneNode(true);
            rendered.replaceChildren();
            let cursor = 0;
            for (const range of ranges) {
                if (range.start > cursor) rendered.append(document.createTextNode(" [...] "));
                appendTextRange(source, rendered, range.start, range.end);
                cursor = range.end;
            }
            if (cursor < text.length) rendered.append(document.createTextNode(" [...]"));
        }
    }
    if (query && matches.length) highlightTextNodes(rendered, query);
    replaceChangedContent(header, rendered);
    header.dataset.renderedSearchQuery = query;
    header.dataset.searchExcerpt = String(isExcerpt);
    header.dataset.searchExpanded = String(isExcerpt && expanded);
    syncPanelHeaderState(header.closest(".panel"));
}

function toggleSearchExcerpt(header, query) {
    if (header?.dataset.searchExcerpt !== "true") return false;
    header.dataset.searchExpanded = String(header.dataset.searchExpanded !== "true");
    animateHeaderHeight(header, () => renderSearchHeader(header, query, true));
    return true;
}

function cancelQueuedSearchFrame() {
    if (queuedSearchFrame === null) {
        return;
    }

    window.cancelAnimationFrame(queuedSearchFrame);
    queuedSearchFrame = null;
}

function queueSearchFrame(callback) {
    cancelQueuedSearchFrame();
    queuedSearchFrame = window.requestAnimationFrame(() => {
        queuedSearchFrame = null;
        callback();
    });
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

    if (collapse && !isAnimationsDisabled()) {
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

function isPanelCollectionVisible(panel, enabledCollections) {
    const collections = (panel.dataset.lineCollections || panel.dataset.lineCollection || "")
        .split("|||")
        .map((collection) => collection.trim())
        .filter(Boolean);

    return collections.length === 0 ||
        collections.every((collection) => enabledCollections.has(collection));
}

function getYearFilter(moduleId = "digesto") {
    return Array.from(yearFilters).find((filter) => filter.dataset.yearFilter === moduleId) ?? null;
}

function getYearFilterBounds(filter) {
    const minYear = Number.parseInt(filter?.dataset.minYear ?? "", 10);
    const maxYear = Number.parseInt(filter?.dataset.maxYear ?? "", 10);

    return {
        min: Number.isNaN(minYear) ? 0 : minYear,
        max: Number.isNaN(maxYear) ? 0 : maxYear,
    };
}

function clampYear(value, minYear, maxYear) {
    const year = Number.parseFloat(value);

    if (Number.isNaN(year)) {
        return minYear;
    }

    return Math.min(maxYear, Math.max(minYear, year));
}

function displayYear(value) {
    return String(Math.round(value));
}

function getYearFilterRange(moduleId = "digesto") {
    const filter = getYearFilter(moduleId);

    if (!filter) {
        return null;
    }

    const { min, max } = getYearFilterBounds(filter);
    const minInput = filter.querySelector("[data-year-filter-min-input]");
    const maxInput = filter.querySelector("[data-year-filter-max-input]");
    const start = clampYear(minInput?.value, min, max);
    const end = clampYear(maxInput?.value, min, max);

    return {
        min: Math.min(start, end),
        max: Math.max(start, end),
        boundsMin: min,
        boundsMax: max,
    };
}

function updateYearFilterDisplay(filter, range) {
    if (!filter || !range) {
        return;
    }

    const spread = Math.max(1, range.boundsMax - range.boundsMin);
    const startPercent = ((range.min - range.boundsMin) / spread) * 100;
    const endPercent = ((range.max - range.boundsMin) / spread) * 100;
    const valueLabel = filter.querySelector("[data-year-filter-value]");
    const clip = filter.querySelector("[data-year-filter-clip]");
    const labelMin = displayYear(range.min);
    const labelMax = displayYear(range.max);

    filter.style.setProperty("--year-filter-start", `${startPercent}%`);
    filter.style.setProperty("--year-filter-end", `${endPercent}%`);
    filter.style.setProperty("--year-filter-width", `${Math.max(0, endPercent - startPercent)}%`);

    if (valueLabel) {
        valueLabel.textContent = labelMin === labelMax
            ? `Anos: ${labelMin}`
            : `Anos: ${labelMin}-${labelMax}`;
    }

    if (clip) {
        clip.setAttribute("x", String(startPercent * 10));
        clip.setAttribute("width", String(Math.max(0, (endPercent - startPercent) * 10)));
    }
}

function setYearFilterRange(filter, minYear, maxYear, { persist = true } = {}) {
    if (!filter) {
        return;
    }

    const bounds = getYearFilterBounds(filter);
    const start = clampYear(minYear, bounds.min, bounds.max);
    const end = clampYear(maxYear, bounds.min, bounds.max);
    const range = {
        min: Math.min(start, end),
        max: Math.max(start, end),
        boundsMin: bounds.min,
        boundsMax: bounds.max,
    };
    const minInput = filter.querySelector("[data-year-filter-min-input]");
    const maxInput = filter.querySelector("[data-year-filter-max-input]");

    if (minInput) {
        minInput.value = String(range.min);
    }

    if (maxInput) {
        maxInput.value = String(range.max);
    }

    updateYearFilterDisplay(filter, range);

    if (persist) {
        writeStorage(`${YEAR_FILTER_STORAGE_KEY}:${filter.dataset.yearFilter}`, {
            min: range.min,
            max: range.max,
        });
    }
}

function restoreYearFilters() {
    for (const filter of yearFilters) {
        const bounds = getYearFilterBounds(filter);
        const storedRange = readStorage(`${YEAR_FILTER_STORAGE_KEY}:${filter.dataset.yearFilter}`, null);

        if (storedRange && typeof storedRange === "object") {
            setYearFilterRange(filter, storedRange.min, storedRange.max, { persist: false });
        } else {
            setYearFilterRange(filter, bounds.min, bounds.max, { persist: false });
        }
    }
}

function isPanelYearVisible(panel) {
    if (panel.dataset.module !== "digesto") {
        return true;
    }

    const range = getYearFilterRange("digesto");

    if (!range) {
        return true;
    }

    const year = Number.parseInt(panel.dataset.year ?? "", 10);

    if (Number.isNaN(year)) {
        return true;
    }

    return year >= range.min && year <= range.max;
}

function applyPanelVisibilityState(panel) {
    panel.hidden = panel.dataset.collectionVisible === "false" || panel.dataset.yearVisible === "false";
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

function getPanelIndent(panel) {
    const indent = Number.parseInt(panel.dataset.indent || "0", 10);

    return Number.isNaN(indent) ? 0 : indent;
}

function buildPanelTree() {
    for (const documentPanel of documentPanels) {
        const stack = [];
        const documentLines = Array.from(documentPanel.querySelectorAll(".panel"));
        panelsByDocument.set(documentPanel, documentLines);
        for (const panel of documentLines) {
            while (stack.length && getPanelIndent(stack.at(-1)) >= getPanelIndent(panel)) stack.pop();
            const parent = stack.at(-1) || null;
            panelTree.set(panel, { parent, children: [] });
            if (parent) panelTree.get(parent).children.push(panel);
            stack.push(panel);
        }
    }
}

function panelHasChildPanels(panel) {
    return Boolean(panelTree.get(panel)?.children.length);
}

function syncPanelHeaderState(panel) {
    const header = panel?.querySelector(".panel-header");
    if (!header) return;
    const hasHiddenChildren = panel.classList.contains("panel-has-hidden-search-children");
    const hasExcerpt = header.dataset.searchExcerpt === "true";
    const hasComments = Array.from(panel.querySelectorAll(".comment-item")).some(isCommentVisible);
    const interactive = hasHiddenChildren || hasExcerpt || hasComments;
    if (interactive) {
        header.setAttribute("role", "button");
        header.setAttribute("tabindex", "0");
        header.removeAttribute("aria-disabled");
        header.setAttribute("aria-expanded", String(!hasHiddenChildren &&
            (header.dataset.searchExpanded === "true" || panel.classList.contains("open"))));
    } else {
        header.removeAttribute("role");
        header.removeAttribute("tabindex");
        header.removeAttribute("aria-expanded");
        header.setAttribute("aria-disabled", "true");
    }
}

function syncHiddenChildrenIndicators(changedPanels = null) {
    // Update descendants before ancestors; unchanged branches retain their indicators.
    const orderedPanels = changedPanels
        ? Array.from(changedPanels).sort((a, b) => getPanelIndent(b) - getPanelIndent(a))
        : Array.from(panels).reverse();
    for (const panel of orderedPanels) {
        const hidden = (panelTree.get(panel)?.children || []).some((child) =>
            !child.hidden && (child.classList.contains("panel-search-hidden") || child.classList.contains("panel-has-hidden-search-children")));
        panel.classList.toggle("panel-has-hidden-search-children", hidden);
        syncPanelHeaderState(panel);
    }
}

function revealImmediateChildren(panel) {
    const query = panel.querySelector(".panel-header").dataset.renderedSearchQuery ?? renderedSearchQuery;
    // Reveal one hidden level in each branch, including branches with visible matches.
    function reveal(parent) {
        for (const child of panelTree.get(parent)?.children || []) {
            if (child.hidden) continue;
            if (child.classList.contains("panel-search-hidden")) {
                child._searchRevealRunId = activeSearchRunId;
                child.classList.remove("panel-search-hidden", "panel-search-context");
                const header = child.querySelector(".panel-header");
                renderSearchHeader(header, query, false);
            } else {
                reveal(child);
            }
        }
    }
    reveal(panel);
    panel._searchRevealRunId = activeSearchRunId;
    panel.classList.remove("panel-search-context");
    syncHiddenChildrenIndicators();
}

function syncSearchResults() {
    activeSearchRunId += 1;
    cancelQueuedSearchFrame();
    cancelSearchPagination();

    const runId = activeSearchRunId;
    const query = (searchInput?.value || "").trim().toLocaleLowerCase();
    const isDigestoInitialPage = !query && getActiveModuleId() === "digesto";
    const compiledQuery = CatenaSearch.compile(query);
    const includeComments = shouldSearchComments();
    const searchComments = Boolean(query && includeComments);
    const results = new Map();
    const matchingPanels = new Set();
    const contextPanels = new Set();
    const loadedPanels = new Set();
    const scopedPanels = Array.from(documentPanels).filter(isDocumentActive)
        .flatMap((documentPanel) => panelsByDocument.get(documentPanel) || []);
    const activePanels = scopedPanels.filter((panel) =>
        panel.dataset.collectionVisible !== "false" && panel.dataset.yearVisible !== "false");
    let cursor = 0;
    let targetCount = isDigestoInitialPage ? DIGESTO_INITIAL_PAGE_SIZE : SEARCH_RESULTS_PAGE_SIZE;
    let firstPage = true;
    let loading = false;
    let changedPanels = new Set();

    function commitSearchPage(pageComplete) {
        if (runId !== activeSearchRunId) return;
        renderedSearchQuery = query;
        document.body.classList.add("search-updating");
        try {
            for (const panel of firstPage ? scopedPanels : changedPanels) {
                const result = results.get(panel);
                const revealed = panel._searchRevealRunId === runId;
                const visible = (!query && (!isDigestoInitialPage || loadedPanels.has(panel))) ||
                    revealed || matchingPanels.has(panel) || contextPanels.has(panel);
                if (!visible) {
                    panel.classList.add("panel-search-hidden");
                    panel.classList.remove("panel-search-context");
                    if (panel.dataset.searchLockOpen === "true") clearSearchOpenState(panel);
                    continue;
                }
                if (!result) continue;

                // Prepare excerpts and highlights while new results are still hidden.
                clearHeaderHeightAnimation(result.header);
                renderSearchHeader(result.header, query, result.matches.length > 0, result.matches);
                for (const [commentItem, searchVisible] of result.comments) {
                    commentItem.dataset.searchVisible = String(searchVisible);
                    for (const target of commentItem.querySelectorAll(".comment-meta, .comment-text")) {
                        applyHighlight(target, includeComments ? query : "");
                    }
                    applyCommentVisibility(commentItem);
                }
                syncCommentSpacing(panel);
                if (result.hasMatchingComment) {
                    panel.dataset.searchLockOpen = "true";
                    if (!panel.classList.contains("open")) {
                        panel.dataset.searchOpenedByFilter = "true";
                        panel.classList.add("open");
                    }
                } else if (panel.dataset.searchLockOpen === "true") {
                    clearSearchOpenState(panel);
                }
                panel.classList.toggle("panel-search-context", Boolean(query && !revealed &&
                    contextPanels.has(panel) && !matchingPanels.has(panel)));
                panel.classList.remove("panel-search-hidden");
            }
            syncHiddenChildrenIndicators(firstPage ? new Set(scopedPanels) : changedPanels);
            for (const panel of changedPanels) updatePanelHeight(panel);
            void document.body.offsetHeight;
        } finally {
            document.body.classList.remove("search-updating");
        }
        firstPage = false;
        changedPanels = new Set();
        loading = !pageComplete;
        const hasMore = Boolean((query || isDigestoInitialPage) && cursor < activePanels.length);
        searchMoreButton.hidden = !hasMore;
        searchMoreButton.disabled = !pageComplete;
        searchMoreButton.textContent = pageComplete
            ? (isDigestoInitialPage ? "Mostrar mais resoluções" : "Mostrar mais resultados")
            : "Pesquisando…";
        if (hasMore && pageComplete && !isDigestoInitialPage) {
            searchPageObserver?.observe(searchMoreButton);
            window.requestAnimationFrame(() => {
                if (runId === activeSearchRunId) maybeLoadMoreSearchResults();
            });
        } else if (!hasMore) {
            loadNextSearchPage = null;
            searchPageObserver?.disconnect();
        }
    }

    function processSearchBatch() {
        if (runId !== activeSearchRunId) return;
        const startedAt = performance.now();
        const startingCursor = cursor;
        const startingMatches = matchingPanels.size;
        while (cursor < activePanels.length &&
            (!query || cursor === startingCursor ||
                (performance.now() - startedAt < SEARCH_WORK_BUDGET_MS &&
                    matchingPanels.size - startingMatches < SEARCH_RESULTS_PER_FRAME)) &&
            ((!query && !isDigestoInitialPage) ||
                (isDigestoInitialPage && loadedPanels.size < targetCount) ||
                (query && matchingPanels.size < targetCount))) {
            const panel = activePanels[cursor++];
            const header = panel.querySelector(".panel-header");
            const matches = query ? getElementMatches(header, compiledQuery) : [];
            const comments = new Map();
            let hasMatchingComment = false;
            for (const commentItem of panel.querySelectorAll(".comment-item")) {
                const searchVisible = !searchComments || (isCommentCollectionVisible(commentItem) &&
                    getElementMatches(commentItem.querySelector(".comment-text"), compiledQuery).length > 0);
                comments.set(commentItem, searchVisible);
                if (searchComments && searchVisible) hasMatchingComment = true;
            }
            results.set(panel, { header, matches, comments, hasMatchingComment });
            if (isDigestoInitialPage) loadedPanels.add(panel);
            if (!query || matches.length || hasMatchingComment) {
                matchingPanels.add(panel);
                changedPanels.add(panel);
                let parent = panelTree.get(panel)?.parent;
                while (parent) {
                    contextPanels.add(parent);
                    changedPanels.add(parent);
                    parent = panelTree.get(parent)?.parent;
                }
            }
        }
        const pageComplete = cursor === activePanels.length ||
            (isDigestoInitialPage && loadedPanels.size >= targetCount) ||
            (query && matchingPanels.size >= targetCount);
        if (pageComplete || changedPanels.size) commitSearchPage(pageComplete);
        if (!pageComplete) queueSearchFrame(processSearchBatch);
    }

    if (query || isDigestoInitialPage) {
        const moduleWindow = Array.from(moduleWindows).find((item) => item.dataset.moduleWindow === getActiveModuleId());
        moduleWindow?.append(searchMoreButton);
        loadNextSearchPage = () => {
            if (runId !== activeSearchRunId || loading || cursor >= activePanels.length) return;
            targetCount += isDigestoInitialPage ? DIGESTO_INITIAL_PAGE_SIZE : SEARCH_RESULTS_PAGE_SIZE;
            loading = true;
            searchMoreButton.disabled = true;
            searchMoreButton.textContent = "Pesquisando…";
            processSearchBatch();
        };
    }
    loading = true;
    processSearchBatch();
}

function syncCollectionVisibility({ persist = true, search = true } = {}) {
    const activeModuleId = getActiveModuleId();
    const enabledCollections = new Set(
        Array.from(collectionToggles)
            .filter((toggle) => toggle.dataset.module === activeModuleId)
            .filter((toggle) => toggle.checked)
            .map((toggle) => toggle.value),
    );

    for (const panel of panels) {
        if (panel.dataset.module !== activeModuleId) {
            continue;
        }

        const header = panel.querySelector(".panel-header");
        const commentItems = panel.querySelectorAll(".comment-item");
        const hasComment = commentItems.length > 0;
        const isLineCollectionEnabled = isPanelCollectionVisible(panel, enabledCollections);

        panel.dataset.collectionVisible = String(isLineCollectionEnabled);
        applyPanelVisibilityState(panel);

        if (!isLineCollectionEnabled) {
            if (panel.dataset.searchLockOpen === "true") {
                clearSearchOpenState(panel);
            }
            continue;
        }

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

    if (search) syncSearchResults();
}

function syncYearFilterVisibility({ persist = true, search = true } = {}) {
    const range = getYearFilterRange("digesto");

    if (!range) {
        return;
    }

    for (const panel of panels) {
        if (panel.dataset.module !== "digesto") {
            continue;
        }

        const isYearEnabled = isPanelYearVisible(panel);

        panel.dataset.yearVisible = String(isYearEnabled);
        applyPanelVisibilityState(panel);

        if (!isYearEnabled && panel.dataset.searchLockOpen === "true") {
            clearSearchOpenState(panel);
        }
    }

    if (persist) {
        persistOpenPanels();
    }

    if (search) syncSearchResults();
}

function restoreCollections() {
    const activeModuleId = getActiveModuleId();
    const storedCollections = readStorage(getScopedStorageKey(COLLECTION_STORAGE_KEY), null);

    if (!Array.isArray(storedCollections)) {
        return;
    }

    const enabledCollections = new Set(storedCollections);

    for (const toggle of collectionToggles) {
        if (toggle.dataset.module !== activeModuleId) {
            continue;
        }

        toggle.checked = enabledCollections.has(toggle.value);
    }
}

function restoreActiveDocuments() {
    const activeModuleId = getActiveModuleId();
    const storedDocumentIds = readStorage(getScopedStorageKey(DOCUMENT_STORAGE_KEY), null);

    if (!Array.isArray(storedDocumentIds)) {
        return;
    }

    const activeDocumentIds = new Set(storedDocumentIds.map(String));

    for (const toggle of documentToggles) {
        if (toggle.dataset.module !== activeModuleId) {
            continue;
        }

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

function setActiveModule(moduleId, { persist = true, restoreState = true } = {}) {
    if (!moduleId) {
        return;
    }

    for (const toggle of moduleToggles) {
        setPressedButtonState(toggle, toggle.dataset.moduleToggle === moduleId);
    }

    for (const moduleWindow of moduleWindows) {
        const isActive = moduleWindow.dataset.moduleWindow === moduleId;

        moduleWindow.hidden = !isActive;
        moduleWindow.classList.toggle("module-active", isActive);
    }

    for (const collectionGroup of moduleCollections) {
        const isActive = collectionGroup.dataset.moduleCollections === moduleId;

        collectionGroup.hidden = !isActive;
        collectionGroup.classList.toggle("module-active", isActive);
    }

    if (persist) {
        writeStorage(MODULE_STORAGE_KEY, moduleId);
    }

    if (restoreState) {
        restoreCollections();
        restoreActiveDocuments();
    }

    syncDocumentPanelOrder();
    syncDocumentVisibility({ persist: false, animate: false, search: false });
    syncCollectionVisibility({ persist: false, search: false });
    syncYearFilterVisibility({ persist: false, search: false });
    restoreOpenPanels();
    syncSearchResults();
    updateMenuPush();
}

function restoreActiveModule() {
    const storedModuleId = readStorage(MODULE_STORAGE_KEY, null);
    const availableModuleIds = new Set(
        Array.from(moduleToggles)
            .map((toggle) => toggle.dataset.moduleToggle)
            .filter(Boolean),
    );
    const moduleId = availableModuleIds.has(storedModuleId)
        ? storedModuleId
        : moduleToggles[0]?.dataset.moduleToggle;

    setActiveModule(moduleId, { persist: false });
}

function bindPanelEvents() {
    for (const panel of panels) {
        if (panel.dataset.bound === "true") {
            continue;
        }

        const header = panel.querySelector(".panel-header");
        const collapse = panel.querySelector(".panel-collapse");
        const copyButton = panel.querySelector(".panel-copy-button");

        if (!header) {
            continue;
        }

        const panelBody = panel.querySelector(".panel-body");

        if (panelBody && panelBodyObserver) {
            panelBodyObserver.observe(panelBody);
        }

        const togglePanelFromHeader = () => {
            if (hasSelectionWithin(header)) {
                return;
            }

            const query = header.dataset.renderedSearchQuery ?? renderedSearchQuery;

            if (query && panel.classList.contains("panel-has-hidden-search-children")) {
                revealImmediateChildren(panel);
                if (header.dataset.searchExcerpt === "true" && header.dataset.searchExpanded !== "true") {
                    toggleSearchExcerpt(header, query);
                }
                return;
            }

            if (query && toggleSearchExcerpt(header, query)) return;
            if (!collapse || isPanelHeaderDisabled(header) || panel.dataset.searchLockOpen === "true") return;
            if (panel.dataset.hasVisibleComments === "false") return;

            if (panel.classList.contains("open")) closePanel(panel);
            else openPanel(panel);
            syncPanelHeaderState(panel);
            persistOpenPanels();
        };

        header.addEventListener("click", togglePanelFromHeader);

        header.addEventListener("keydown", (event) => {
            if (event.key !== "Enter" && event.key !== " ") {
                return;
            }

            event.preventDefault();
            togglePanelFromHeader();
        });

        if (copyButton) {
            copyButton.removeAttribute("title");
            copyButton.textContent = "";

            copyButton.addEventListener("click", async (event) => {
                event.preventDefault();
                event.stopPropagation();

                const text = getPanelCopyText(panel);

                if (!text) {
                    return;
                }

                try {
                    await copyTextToClipboard(text);
                    copyButton.classList.add("copied");
                    copyButton.textContent = "";

                    window.setTimeout(() => {
                        copyButton.classList.remove("copied");
                        copyButton.textContent = "";
                    }, 900);
                } catch (error) {
                    console.error(error);
                }
            });
        }

        panel.dataset.bound = "true";
    }
}

function bindYearFilterEvents() {
    for (const filter of yearFilters) {
        if (filter.dataset.bound === "true") {
            continue;
        }

        const minInput = filter.querySelector("[data-year-filter-min-input]");
        const maxInput = filter.querySelector("[data-year-filter-max-input]");

        if (!minInput || !maxInput) {
            continue;
        }

        const readRangeFromInputs = (event) => {
            let minYear = Number.parseFloat(minInput.value);
            let maxYear = Number.parseFloat(maxInput.value);

            if (minYear > maxYear) {
                if (event.target === minInput) {
                    maxYear = minYear;
                } else {
                    minYear = maxYear;
                }
            }

            return { minYear, maxYear };
        };

        const snapRangeToYears = (range) => ({
            minYear: Math.round(range.minYear),
            maxYear: Math.round(range.maxYear),
        });

        const handleInput = (event) => {
            const { minYear, maxYear } = readRangeFromInputs(event);

            filter.classList.add("is-dragging");
            setYearFilterRange(filter, minYear, maxYear, { persist: false });
        };

        const handleChange = (event) => {
            const { minYear, maxYear } = snapRangeToYears(readRangeFromInputs(event));

            filter.classList.remove("is-dragging");
            setYearFilterRange(filter, minYear, maxYear);
            syncYearFilterVisibility();
        };

        minInput.addEventListener("input", handleInput);
        maxInput.addEventListener("input", handleInput);
        minInput.addEventListener("change", handleChange);
        maxInput.addEventListener("change", handleChange);
        filter.dataset.bound = "true";
    }
}

window.addEventListener("resize", () => {
    updateMenuPush();
    maybeLoadMoreSearchResults();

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

for (const toggle of moduleToggles) {
    toggle.addEventListener("click", () => {
        setActiveModule(toggle.dataset.moduleToggle);
    });
}

for (const toggle of documentToggles) {
    toggle.draggable = false;

    toggle.addEventListener("pointerdown", (event) => {
        prepareDocumentTogglePointerDrag(event, toggle);
    });

    toggle.addEventListener("click", (event) => {
        if (suppressDocumentToggleClick) {
            event.preventDefault();
            return;
        }

        const isActive = toggle.getAttribute("aria-pressed") === "true";

        if (isActive && getActiveDocumentIds().length <= 1) {
            return;
        }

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

if (nightModeToggle) {
    nightModeToggle.addEventListener("change", () => {
        setDisplayPreference(
            nightModeToggle,
            "night-mode",
            NIGHT_MODE_STORAGE_KEY,
            nightModeToggle.checked,
        );
    });
}

if (searchInput) {
    searchInput.addEventListener("input", scheduleSearchResultsFromInput);
    searchInput.addEventListener("change", flushSearchResultsFromInput);
    searchInput.addEventListener("blur", flushSearchResultsFromInput);
}

if (searchCommentsToggle) {
    searchCommentsToggle.addEventListener("change", syncSearchResults);
}

restoreDisplayPreferences();
restoreDocumentOrder();
bindYearFilterEvents();
restoreYearFilters();
buildPanelTree();
bindPanelEvents();
restoreActiveModule();
