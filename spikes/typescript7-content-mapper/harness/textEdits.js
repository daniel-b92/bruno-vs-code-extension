// Applies LSP text edits to a document, like a client does.
"use strict";

/**
 * @param {string} text
 * @param {{ range: { start: Position, end: Position }, newText: string }[]} edits non-overlapping. Insertions at the
 * same position appear in the result in the order of the array.
 *
 * @typedef {{ line: number, character: number }} Position
 */
function applyTextEdits(text, edits) {
    const lineStarts = [
        0,
        ...[...text.matchAll(/\n/g)].map((m) => m.index + 1),
    ];
    const offsetOf = ({ line, character }) => lineStarts[line] + character;
    const sorted = edits
        .map(({ range, newText }) => ({
            start: offsetOf(range.start),
            end: offsetOf(range.end),
            newText,
        }))
        .sort((a, b) => a.start - b.start);

    return sorted.reduceRight(
        (result, { start, end, newText }) =>
            result.slice(0, start) + newText + result.slice(end),
        text,
    );
}

module.exports = { applyTextEdits };
