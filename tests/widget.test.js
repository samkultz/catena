const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { JSDOM } = require('jsdom');

function panel(id, indent, text, comment = '', attrs = '') {
    return `<div class="panel panel-search-hidden" data-module="test" data-panel-id="${id}" data-indent="${indent}" ${attrs}>
    <div class="panel-header" data-header-markdown="Título">${text}</div>
    ${comment ? `<div class="panel-collapse"><div class="panel-body"><article class="comment-item" data-collection="A"><span class="comment-text">${comment}</span></article></div></div>` : ''}</div>`;
}
function setup(content, { extraDocuments = '', pageSize = 20, clockStep = 0, initialQuery = '' } = {}) {
    const dom = new JSDOM(`<body class="animations-disabled"><input id="search-input">
    <input class="collection-toggle" data-module="test" value="A" type="checkbox" checked>
    <button class="module-toggle" data-module-toggle="test" aria-pressed="true"></button>
    <button class="document-toggle" data-module="test" data-document-toggle="test:doc" aria-pressed="true"></button>
    <section class="module-window" data-module-window="test"><div class="document-panel" data-module="test" data-document-id="test:doc">${content}</div></section>${extraDocuments}</body>`,
    { url: 'http://localhost/', runScripts: 'outside-only', pretendToBeVisual: true });
    const { window } = dom;
    window.document.querySelector('#search-input').value = initialQuery;
    if (clockStep) {
        let elapsed = 0;
        window.performance.now = () => (elapsed += clockStep);
    }
    // Fix the page size for pagination fixtures; production may use a different size.
    const widget = fs.readFileSync('static/widget.js', 'utf8')
        .replace(/const SEARCH_RESULTS_PAGE_SIZE = \d+;/, `const SEARCH_RESULTS_PAGE_SIZE = ${pageSize};`);
    window.eval(fs.readFileSync('static/search.js', 'utf8') + '\n' + widget +
        '\nwindow.searchPending = () => queuedSearchFrame !== null;');
    const get = (id) => window.document.querySelector(`[data-panel-id="${id}"]`);
    const query = (value) => {
        const input = window.document.querySelector('#search-input');
        input.value = value;
        input.dispatchEvent(new window.Event('input'));
        input.dispatchEvent(new window.Event('change'));
    };
    return { dom, window, get, query, click: (id) => get(id).querySelector('.panel-header').click() };
}
const hidden = (panel) => panel.hidden || panel.classList.contains('panel-search-hidden');
const brown = (panel) => panel.classList.contains('panel-has-hidden-search-children');

test('a restored search keeps unprocessed cells out of the initial layout', async () => {
    const text = 'Título ' + Array.from({ length: 150 }, (_, i) => i === 80 ? 'igreja' : `palavra${i}`).join(' ');
    const app = setup(Array.from({ length: 45 }, (_, i) => panel(String(i), 0, text)).join(''),
        { initialQuery: 'igreja' });
    try {
        const visible = [...app.window.document.querySelectorAll('.panel')].filter(p => !hidden(p));
        assert.ok(visible.length > 0 && visible.length <= 10);
        for (const cell of visible) {
            assert.equal(cell.querySelector('.panel-header').dataset.searchExcerpt, 'true');
            assert.equal(cell.querySelector('.search-underline').textContent, 'igreja');
        }
        assert.equal(hidden(app.get('20')), true);
        await settleSearch(app);
        assert.equal(hidden(app.get('19')), false);
        assert.equal(hidden(app.get('20')), true);
        assert.equal(hidden(app.get('44')), true);
    } finally { app.window.close(); }
});

test('brown cells reveal one hidden level; gray ancestors open their chapter', () => {
    const app = setup(panel('chapter', 0, 'Capítulo') + panel('article', 1, 'igreja') +
        panel('child', 2, 'Parágrafo') + panel('grandchild', 3, 'Alínea') +
        panel('sibling', 1, 'Artigo seguinte') + panel('other', 0, 'Outro capítulo'));
    try {
        app.query('igreja');
        assert.ok(brown(app.get('article')));
        app.click('article');
        assert.equal(hidden(app.get('child')), false);
        assert.equal(hidden(app.get('grandchild')), true);
        assert.ok(brown(app.get('child')));
        assert.equal(hidden(app.get('sibling')), true);
        app.click('child');
        assert.equal(hidden(app.get('grandchild')), false);
        assert.equal(brown(app.get('article')), false);
        assert.ok(app.get('chapter').classList.contains('panel-search-context'));
        app.click('chapter');
        assert.equal(hidden(app.get('sibling')), false);
        assert.equal(hidden(app.get('other')), true);
        app.query('');
        assert.equal(hidden(app.get('other')), false);
        assert.equal(brown(app.get('chapter')), false);
    } finally { app.dom.window.close(); }
});

test('excerpt and locked matching comments cannot consume the brown-cell click', () => {
    const text = 'Título ' + Array.from({length: 160}, (_, i) => i === 80 ? 'igreja' : `texto${i}`).join(' ');
    const app = setup(panel('article', 0, text, 'igreja') + panel('child', 1, 'Parágrafo'));
    try {
        app.query('igreja');
        assert.equal(app.get('article').dataset.searchLockOpen, 'true');
        assert.ok(brown(app.get('article')));
        assert.equal(app.get('article').querySelector('.panel-header').dataset.searchExcerpt, 'true');
        app.click('article');
        assert.equal(hidden(app.get('child')), false);
        assert.equal(brown(app.get('article')), false);
        assert.equal(app.get('article').querySelector('.panel-header').textContent, text);
    } finally { app.dom.window.close(); }
});

test('skipped indent levels work with keyboard and respect collection filters', () => {
    const app = setup(panel('parent', 0, 'igreja') + panel('child', 3, 'Parágrafo') +
        panel('filtered', 3, 'Oculto', '', 'data-line-collection="B"'));
    try {
        app.query('igreja');
        const header = app.get('parent').querySelector('.panel-header');
        assert.equal(header.getAttribute('tabindex'), '0');
        header.dispatchEvent(new app.window.KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
        assert.equal(hidden(app.get('child')), false);
        assert.equal(hidden(app.get('filtered')), true);
        assert.equal(brown(app.get('parent')), false);
    } finally { app.dom.window.close(); }
});

test('exact results and highlights agree, preserve markup and reset', () => {
    const app = setup(panel('hit', 0, 'O <strong>CONCÍLIO</strong> da igreja.') + panel('miss', 0, 'Outro texto'));
    try {
        app.query('concilio');
        assert.equal(hidden(app.get('hit')), false);
        assert.equal(hidden(app.get('miss')), true);
        assert.equal(app.get('hit').querySelector('strong .search-underline').textContent, 'CONCÍLIO');
        assert.equal(app.get('hit').querySelector('.panel-header').dataset.searchExcerpt, 'false');
        app.query('');
        assert.equal(app.get('hit').querySelector('.search-underline'), null);
        assert.equal(app.get('hit').querySelector('strong').textContent, 'CONCÍLIO');
    } finally { app.dom.window.close(); }
});

test('merged excerpts show the title and nearby words only once and retain formatting', () => {
    const body = Array.from({ length: 180 }, (_, i) => [30, 40].includes(i) ? '<strong>igreja</strong>' : `palavra${i}`).join(' ');
    const app = setup(panel('hit', 0, `<strong>Título</strong> ${body}`));
    try {
        app.query('igreja');
        const header = app.get('hit').querySelector('.panel-header');
        assert.equal(header.textContent.match(/Título/g).length, 1);
        assert.equal(header.textContent.match(/palavra29\b/g).length, 1);
        assert.equal(header.querySelectorAll('strong .search-underline').length, 2);
        assert.equal(header.textContent.match(/\[\.\.\.\]/g).length, 1);
        app.click('hit');
        assert.equal(header.textContent.includes('[...]'), false);
        app.click('hit');
        assert.equal(header.textContent.match(/palavra29\b/g).length, 1);
    } finally { app.dom.window.close(); }
});

test('year-filtered children do not cause a brown indicator', () => {
    const app = setup(panel('parent', 0, 'igreja') + panel('child', 1, 'Oculto', '', 'data-year-visible="false"'));
    try {
        app.query('igreja');
        assert.equal(brown(app.get('parent')), false);
        assert.equal(hidden(app.get('child')), true);
    } finally { app.dom.window.close(); }
});

test('new searches cancel queued batches and use original text after excerpt expansion', async () => {
    const text = 'Título ' + Array.from({ length: 150 }, (_, i) => i === 80 ? 'igreja' : `palavra${i}`).join(' ');
    const app = setup(Array.from({ length: 130 }, (_, i) => panel(String(i), 0, text)).join(''));
    try {
        app.query('igreja');
        app.click('0');
        app.query('zzzzzzzzz');
        await settleSearch(app);
        assert.ok([...app.window.document.querySelectorAll('.panel')].every(hidden));
        app.query('');
        assert.equal(app.get('0').querySelector('.panel-header').textContent, text);
        assert.equal(app.window.document.querySelector('.panel-search-hidden'), null);
        assert.equal(app.window.document.querySelector('.search-underline'), null);
    } finally { app.dom.window.close(); }
});

async function settleSearch(app) {
    for (let i = 0; app.window.searchPending() && i < 200; i++) {
        await new Promise(resolve => app.window.requestAnimationFrame(resolve));
    }
    assert.equal(app.window.searchPending(), false, 'the requested page must finish');
}

async function loadAllPages(app) {
    await settleSearch(app);
    const button = app.window.document.querySelector('#search-more-results');
    for (let page = 0; button && !button.hidden && page < 20; page++) {
        button.click();
        await settleSearch(app);
    }
    assert.ok(!button || button.hidden, 'pagination must finish');
}

test('surviving results stay visible while the replacement page is prepared', async () => {
    const app = setup(Array.from({ length: 130 }, (_, i) => panel(String(i), 0,
        i < 60 ? 'igreja batismo' : 'igreja concílio')).join('') + panel('new', 0, 'concílio'));
    try {
        app.query('igreja');
        await loadAllPages(app);
        app.query('concilio');
        assert.equal(hidden(app.get('65')), false);
        await settleSearch(app);
        assert.equal(hidden(app.get('0')), true);
        assert.equal(hidden(app.get('65')), false);
        assert.equal(hidden(app.get('129')), true, 'later matches wait for navigation');
        await loadAllPages(app);
        assert.equal(hidden(app.get('new')), false);
    } finally { app.window.close(); }
});

test('equivalent normalized results preserve header and comment DOM nodes', () => {
    const app = setup(panel('hit', 0, '<strong>CONCÍLIO</strong> da igreja', 'CONCÍLIO'));
    try {
        app.query('concilio');
        const header = app.get('hit').querySelector('.panel-header');
        const strong = header.querySelector('strong');
        const comment = app.get('hit').querySelector('.comment-text');
        const underline = comment.firstChild;
        const selection = app.window.getSelection();
        const range = app.window.document.createRange();
        range.selectNodeContents(strong);
        selection.addRange(range);
        app.query('concílio');
        assert.equal(header.querySelector('strong'), strong);
        assert.equal(comment.firstChild, underline);
        assert.equal(selection.toString(), 'CONCÍLIO');
    } finally { app.window.close(); }
});

test('search updates keep an expanded matching excerpt open', () => {
    const text = 'Título ' + Array.from({ length: 150 }, (_, i) => i === 80 ? 'igreja' : `palavra${i}`).join(' ');
    const app = setup(panel('hit', 0, text));
    try {
        app.query('igreja');
        app.click('hit');
        const header = app.get('hit').querySelector('.panel-header');
        app.query('IGREJA');
        assert.equal(header.dataset.searchExpanded, 'true');
        assert.equal(header.textContent, text);
        app.click('hit');
        assert.equal(header.dataset.searchExpanded, 'false');
        assert.ok(header.textContent.includes('[...]'));
    } finally { app.window.close(); }
});

test('typing cancels an unfinished search before the debounce runs', async () => {
    const app = setup(Array.from({ length: 130 }, (_, i) => panel(String(i), 0, 'igreja concílio')).join(''), { clockStep: 1 });
    try {
        app.query('igreja');
        await settleSearch(app);
        app.query('zzzzzzzzz');
        const input = app.window.document.querySelector('#search-input');
        input.value = 'concilio';
        input.dispatchEvent(new app.window.Event('input'));
        await settleSearch(app);
        assert.equal(hidden(app.get('19')), false);
        assert.equal(app.get('19').querySelector('.search-underline').textContent, 'igreja');
        input.dispatchEvent(new app.window.Event('change'));
        await settleSearch(app);
        assert.equal(app.get('19').querySelector('.search-underline').textContent, 'concílio');
    } finally { app.window.close(); }
});

test('search cancels unfinished height animations without changing the animation preference', () => {
    const text = 'Título ' + Array.from({ length: 150 }, (_, i) => i === 80 ? 'igreja' : `palavra${i}`).join(' ');
    const app = setup(panel('hit', 0, text, 'igreja'));
    try {
        app.window.document.body.classList.remove('animations-disabled');
        app.query('igreja');
        app.click('hit');
        const header = app.get('hit').querySelector('.panel-header');
        assert.notEqual(header.style.maxHeight, '');
        app.query('IGREJA');
        assert.equal(header.style.maxHeight, '');
        assert.equal(header.style.overflow, '');
        assert.equal(header.dataset.searchExpanded, 'true');
        const comment = app.get('hit').querySelector('.comment-item');
        assert.ok(!comment._transitionHandler);
        assert.equal(app.window.document.body.classList.contains('animations-disabled'), false);
        assert.equal(app.window.document.body.classList.contains('search-updating'), false);
    } finally { app.window.close(); }
});

test('the first 20 matches appear and searching pauses until navigation', async () => {
    const app = setup(Array.from({ length: 130 }, (_, i) => panel(String(i), 0, 'igreja concílio')).join(''));
    try {
        app.query('concilio igreja');
        assert.equal(hidden(app.get('0')), false);
        assert.equal(app.get('0').querySelectorAll('.search-underline').length, 2);
        await settleSearch(app);
        assert.equal(hidden(app.get('19')), false);
        assert.equal(hidden(app.get('20')), true);
        const firstText = app.get('0').querySelector('.panel-header').firstChild;
        await settleSearch(app);
        assert.equal(hidden(app.get('20')), true, 'idle frames must not load the next page');
        await loadAllPages(app);
        assert.equal(hidden(app.get('129')), false);
        assert.equal(app.get('0').querySelector('.panel-header').firstChild, firstText);
    } finally { app.window.close(); }
});

test('a chapter is not hidden before a matching descendant in a later batch is checked', async () => {
    const app = setup(panel('chapter', 0, 'Capítulo') +
        Array.from({ length: 130 }, (_, i) => panel(String(i), 1, i === 129 ? 'igreja concílio' : 'igreja')).join(''), { clockStep: 1 });
    try {
        app.query('igreja');
        await settleSearch(app);
        app.query('concilio');
        assert.equal(hidden(app.get('chapter')), false);
        assert.equal(hidden(app.get('0')), false, 'keep the previous page during the sparse scan');
        await settleSearch(app);
        assert.equal(hidden(app.get('chapter')), false);
        assert.ok(app.get('chapter').classList.contains('panel-search-context'));
        app.query('ausente');
        assert.equal(hidden(app.get('chapter')), false);
        await settleSearch(app);
        assert.equal(hidden(app.get('chapter')), true);
    } finally { app.window.close(); }
});

test('comment search requires the exact words in any order', () => {
    const app = setup(panel('hit', 0, 'Título', 'Igreja local') +
        panel('similar', 0, 'Título', 'Igrejas locais') + panel('missing', 0, 'Título', 'igreja'));
    try {
        app.query('local igreja');
        assert.equal(hidden(app.get('hit')), false);
        assert.equal(app.get('hit').querySelectorAll('.comment-text .search-underline').length, 2);
        assert.equal(hidden(app.get('similar')), true);
        assert.equal(hidden(app.get('missing')), true);
        app.query('igrjea');
        assert.equal(hidden(app.get('hit')), true);
    } finally { app.window.close(); }
});

test('cells expanded during a progressive search stay visible after the final batch', async () => {
    const app = setup(panel('parent', 0, 'igreja') + panel('child', 1, 'Parágrafo') +
        Array.from({ length: 130 }, (_, i) => panel(String(i), 0, 'igreja')).join(''));
    try {
        app.query('ausente');
        await settleSearch(app);
        app.query('igreja');
        assert.ok(brown(app.get('parent')));
        app.click('parent');
        assert.equal(hidden(app.get('child')), false);
        await settleSearch(app);
        assert.equal(hidden(app.get('child')), false);
        assert.equal(brown(app.get('parent')), false);
    } finally { app.window.close(); }
});

test('a new result is highlighted and compressed before its hidden class is removed', async () => {
    const text = 'Título ' + Array.from({ length: 150 }, (_, i) => i === 80 ? 'igreja' : `palavra${i}`).join(' ');
    const app = setup(Array.from({ length: 45 }, (_, i) => panel(String(i), 0, text)).join(''));
    try {
        app.query('igreja');
        await settleSearch(app);
        const next = app.get('20');
        const header = next.querySelector('.panel-header');
        assert.equal(hidden(next), true);
        let preparedBeforeReveal = false;
        const remove = next.classList.remove.bind(next.classList);
        next.classList.remove = (...tokens) => {
            if (tokens.includes('panel-search-hidden')) {
                assert.equal(header.dataset.searchExcerpt, 'true');
                assert.equal(header.querySelector('.search-underline').textContent, 'igreja');
                assert.ok(header.textContent.length < text.length);
                preparedBeforeReveal = true;
            }
            return remove(...tokens);
        };
        app.window.document.querySelector('#search-more-results').click();
        await settleSearch(app);
        assert.ok(preparedBeforeReveal);
        assert.equal(hidden(next), false);
        assert.equal(hidden(app.get('39')), false);
        assert.equal(hidden(app.get('40')), true);
    } finally { app.window.close(); }
});

test('scrolling near the end loads another 20 results without rebuilding the first page', async () => {
    const app = setup(Array.from({ length: 45 }, (_, i) => panel(String(i), 0, 'igreja')).join(''));
    try {
        app.query('igreja');
        await settleSearch(app);
        const first = app.get('0').querySelector('.panel-header').firstChild;
        const button = app.window.document.querySelector('#search-more-results');
        button.getBoundingClientRect = () => ({ top: 100, bottom: 120 });
        button.getBoundingClientRect = () => ({ top: 100, bottom: 120 });
        app.window.dispatchEvent(new app.window.Event('scroll'));
        button.getBoundingClientRect = () => ({ top: 0, bottom: 0 });
        await settleSearch(app);
        assert.equal(hidden(app.get('39')), false);
        assert.equal(hidden(app.get('40')), true);
        assert.equal(app.get('0').querySelector('.panel-header').firstChild, first);
        button.getBoundingClientRect = () => ({ top: 100, bottom: 120 });
        app.window.dispatchEvent(new app.window.Event('scroll'));
        button.getBoundingClientRect = () => ({ top: 0, bottom: 0 });
        await settleSearch(app);
        assert.equal(hidden(app.get('44')), false);
        assert.equal(button.hidden, true);
    } finally { app.window.close(); }
});

test('page size counts matching resolutions, not scanned cells or context ancestors', async () => {
    const app = setup(panel('chapter', 0, 'Capítulo') + Array.from({ length: 130 }, (_, i) =>
        panel(String(i), 1, i % 3 === 0 ? 'igreja' : 'sem resultado')).join(''));
    try {
        app.query('igreja');
        await settleSearch(app);
        assert.equal(hidden(app.get('chapter')), false);
        assert.equal(hidden(app.get('57')), false);
        assert.equal(hidden(app.get('60')), true);
        assert.equal(app.window.document.querySelectorAll('.panel:not(.panel-search-hidden)').length, 21);
    } finally { app.window.close(); }
});

test('new queries and clearing the input cancel pagination from the previous query', async () => {
    const app = setup(Array.from({ length: 100 }, (_, i) => panel(String(i), 0,
        i < 45 ? 'igreja' : 'concilio')).join(''));
    try {
        app.query('igreja');
        app.query('concilio');
        await settleSearch(app);
        assert.equal(hidden(app.get('0')), true);
        assert.equal(hidden(app.get('45')), false);
        const button = app.window.document.querySelector('#search-more-results');
        button.click();
        await settleSearch(app);
        assert.equal(hidden(app.get('84')), false);
        assert.equal(hidden(app.get('85')), true);
        app.query('');
        assert.equal(button.hidden, true);
        assert.equal(app.window.document.querySelector('.panel-search-hidden'), null);
        assert.equal(app.window.document.querySelector('.search-underline'), null);
        app.window.dispatchEvent(new app.window.Event('scroll'));
        assert.equal(app.window.document.querySelector('.panel-search-hidden'), null);
    } finally { app.window.close(); }
});

test('sparse matches appear prepared while the first page is still being filled', async () => {
    const app = setup(Array.from({ length: 130 }, (_, i) => panel(String(i), 0,
        [0, 129].includes(i) ? 'igreja' : 'sem resultado')).join(''), { clockStep: 1 });
    try {
        app.query('igreja');
        assert.equal(hidden(app.get('0')), false);
        assert.equal(app.get('0').querySelector('.search-underline').textContent, 'igreja');
        assert.equal(hidden(app.get('129')), true);
        const button = app.window.document.querySelector('#search-more-results');
        assert.equal(button.disabled, true);
        await settleSearch(app);
        assert.equal(hidden(app.get('129')), false);
        assert.equal(button.hidden, true);
    } finally { app.window.close(); }
});

test('search does not read or mutate panels in inactive documents', async () => {
    const inactive = `<section class="module-window" data-module-window="inactive" hidden>
        <div class="document-panel" data-module="inactive" data-document-id="inactive:doc" hidden>
        ${Array.from({ length: 300 }, (_, i) => panel(`inactive-${i}`, 0, 'igreja')).join('')}
        </div></section>`;
    const app = setup(panel('hit', 0, 'igreja'), { extraDocuments: inactive });
    try {
        const document = app.window.document.querySelector('[data-document-id="inactive:doc"]');
        const mutations = [];
        const observer = new app.window.MutationObserver(records => mutations.push(...records));
        observer.observe(document, { subtree: true, childList: true, attributes: true, characterData: true });
        for (const item of document.querySelectorAll('.panel')) {
            item.querySelector = () => { throw new Error('inactive panel read'); };
            item.querySelectorAll = () => { throw new Error('inactive panel read'); };
        }
        app.query('igreja');
        await settleSearch(app);
        mutations.push(...observer.takeRecords());
        assert.equal(mutations.length, 0);
        assert.equal(app.get('hit').querySelector('.search-underline').textContent, 'igreja');
        observer.disconnect();
    } finally { app.window.close(); }
});

test('the debounce callback immediately adds prepared matches without waiting for a full page', () => {
    const text = 'Título ' + Array.from({ length: 150 }, (_, i) => i === 80 ? 'igreja' : `palavra${i}`).join(' ');
    const app = setup(Array.from({ length: 50 }, (_, i) => panel(String(i), 0, text)).join(''), { clockStep: 1 });
    try {
        let debounce;
        const setTimeout = app.window.setTimeout.bind(app.window);
        app.window.setTimeout = (callback, delay, ...args) => {
            if (delay === 450) { debounce = callback; return 12345; }
            return setTimeout(callback, delay, ...args);
        };
        const input = app.window.document.querySelector('#search-input');
        input.value = 'igreja';
        input.dispatchEvent(new app.window.Event('input'));
        assert.equal(app.get('0').querySelector('.search-underline'), null);
        debounce();
        const header = app.get('0').querySelector('.panel-header');
        assert.equal(hidden(app.get('0')), false);
        assert.equal(header.dataset.searchExcerpt, 'true');
        assert.equal(header.querySelector('.search-underline').textContent, 'igreja');
        assert.equal(app.window.searchPending(), true, 'other results are still being searched');
    } finally { app.window.close(); }
});

test('pagination honors the configured page size independently of work slices', async () => {
    const app = setup(Array.from({ length: 120 }, (_, i) => panel(String(i), 0, 'igreja')).join(''), { pageSize: 100 });
    try {
        app.query('igreja');
        await settleSearch(app);
        assert.equal(hidden(app.get('99')), false);
        assert.equal(hidden(app.get('100')), true);
        app.window.document.querySelector('#search-more-results').click();
        await settleSearch(app);
        assert.equal(hidden(app.get('119')), false);
    } finally { app.window.close(); }
});
