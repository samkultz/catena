const test = require('node:test');
const assert = require('node:assert/strict');
const search = require('../static/search.js');
const matches = (text, query) => search.findMatches(search.createIndex(text), query);

test('search ignores case and accents and accepts nearby terms in any order', () => {
    const text = 'O CONCÍLIO examina a constituição da igreja.';
    assert.equal(matches(text, 'constituicao concilio').length, 2);
    assert.equal(matches(text, 'concilio ausente').length, 0);
});

test('search rejects similar words and typing errors', () => {
    for (const query of ['igrejaa', 'igrejas', 'igrexa', 'igrea', 'igrjea']) {
        assert.equal(matches('A igreja local', query).length, 0, query);
    }
    assert.equal(matches('paz ano 1950', 'pai').length, 0);
    assert.equal(matches('1950', '1951').length, 0);
    assert.equal(matches('igreja', 'igxxxx').length, 0);
});

test('whole words, punctuation and normalized offsets remain correct', () => {
    assert.equal(matches('Art. 1º e Art. 2º', '1º Art.').length, 3);
    assert.equal(matches('presbiteriana', 'presbit').length, 0);
    const text = '😀 CONCI\u0301LIO e constituição';
    const [range] = matches(text, 'concilio');
    assert.equal(text.slice(range.start, range.end), 'CONCI\u0301LIO');
});

function passage(positions) {
    return Array.from({ length: 200 }, (_, i) => positions.includes(i) ? 'igreja' : `palavra${i}`).join(' ');
}

test('overlapping and nearby excerpts merge without repeating words or title', () => {
    for (const positions of [[30, 40], [30, 82], [30, 30]]) {
        const text = passage(positions);
        const ranges = search.excerptRanges(text, matches(text, 'igreja'), { headerEnd: 8 });
        assert.equal(ranges.length, 1);
        assert.equal(ranges[0].start, 0);
        const excerpt = text.slice(ranges[0].start, ranges[0].end);
        assert.equal(excerpt.match(/palavra29\b/g).length, 1);
    }
});

test('distant excerpts stay ordered and do not overlap', () => {
    const text = passage([30, 150]);
    const ranges = search.excerptRanges(text, matches(text, 'igreja'));
    assert.equal(ranges.length, 2);
    assert.ok(ranges[0].end < ranges[1].start);
});

test('short results remain complete', () => {
    const text = 'A igreja local.';
    assert.deepEqual(search.excerptRanges(text, matches(text, 'igreja')), [{ start: 0, end: text.length }]);
});

test('a chain of repeated terms extends one excerpt from the first occurrence through the last', () => {
    const positions = [30, 50, 70, 90, 110, 130, 150];
    const text = passage(positions);
    const ranges = search.excerptRanges(text, matches(text, 'igreja'));
    assert.equal(ranges.length, 1);
    assert.equal(ranges[0].start, text.indexOf('palavra6 '));
    assert.equal(ranges[0].end, text.indexOf('palavra176 ') - 1);
    const excerpt = text.slice(ranges[0].start, ranges[0].end);
    assert.equal(excerpt.match(/igreja/g).length, positions.length);
    assert.equal(excerpt.match(/palavra100\b/g).length, 1);
    assert.ok(excerpt.split(/\s+/).length > 50);
});
