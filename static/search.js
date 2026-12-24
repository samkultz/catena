/* Shared matching rules for filtering, excerpts and highlights. */
const CatenaSearch = (() => {
    function normalize(text) {
        return text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
    }

    function createIndex(text) {
        const normalized = normalize(text);
        // Most Portuguese text keeps its UTF-16 offsets after normalization.
        let offsets = null;
        if (normalized.length !== text.length || /\p{M}/u.test(text)) {
            offsets = [];
            let offset = 0;
            for (const character of text) {
                const value = normalize(character);
                for (let i = 0; i < value.length; i += 1) offsets.push(offset);
                offset += character.length;
            }
            offsets.push(text.length);
        }
        const words = Array.from(normalized.matchAll(/[\p{L}\p{N}]+/gu), (match) => ({
            text: match[0], start: match.index, end: match.index + match[0].length,
        }));
        const wordsByText = new Map();
        for (const word of words) {
            const matches = wordsByText.get(word.text) || [];
            matches.push({ start: word.start, end: word.end });
            wordsByText.set(word.text, matches);
        }
        return { normalized, offsets, wordsByText };
    }

    function compile(query) {
        const normalized = normalize(query.trim()).replace(/\s+/g, " ");
        return { normalized, terms: [...new Set(normalized.match(/[\p{L}\p{N}]+/gu) || [])] };
    }

    function mergeRanges(ranges, gap = 0) {
        const merged = [];
        for (const range of ranges.sort((a, b) => a.start - b.start)) {
            const previous = merged.at(-1);
            if (previous && range.start <= previous.end + gap) {
                previous.end = Math.max(previous.end, range.end);
            } else {
                merged.push({ ...range });
            }
        }
        return merged;
    }

    function findMatches(index, query) {
        if (typeof query === "string") query = compile(query);
        if (!query.normalized) return [];
        const { normalized, wordsByText, offsets } = index;
        const ranges = [];
        if (!query.terms.length) {
            let start = normalized.indexOf(query.normalized);
            while (start !== -1) {
                ranges.push({ start, end: start + query.normalized.length });
                start = normalized.indexOf(query.normalized, start + query.normalized.length);
            }
        } else {
            for (const term of query.terms) {
                const matches = wordsByText.get(term) || [];
                if (!matches.length) return [];
                ranges.push(...matches);
            }
        }
        return mergeRanges(ranges.map(({ start, end }) => ({ start: offsets ? offsets[start] : start, end: offsets ? offsets[end] : end })));
    }

    function excerptRanges(text, matches, { wordLimit = 50, before = 24, mergeGap = 8, headerEnd = 0 } = {}) {
        const words = Array.from(text.matchAll(/\S+/g), (match) => ({ start: match.index, end: match.index + match[0].length }));
        if (!matches.length || words.length <= wordLimit) return [{ start: 0, end: text.length }];
        const ranges = matches.map((match) => {
            const first = words.findIndex((word) => word.end > match.start);
            let last = words.findIndex((word) => word.end >= match.end);
            if (last < 0) last = words.length - 1;
            const start = Math.max(0, Math.min(first - before, words.length - wordLimit));
            return { start, end: Math.min(words.length, Math.max(start + wordLimit, last + 1)) };
        });
        if (headerEnd > 0 && headerEnd < text.length) {
            ranges.push({ start: 0, end: words.filter((word) => word.start < headerEnd).length });
        }
        return mergeRanges(ranges, mergeGap).map(({ start, end }) => ({ start: words[start].start, end: words[end - 1].end }));
    }

    return { createIndex, compile, findMatches, excerptRanges };
})();

if (typeof module !== "undefined") module.exports = CatenaSearch;
