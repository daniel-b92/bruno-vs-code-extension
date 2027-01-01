import { wrapInCodeSpan } from "./wrapInCodeSpan";

/**
 * Wraps content in a code span for use inside a Markdown table cell.
 * In a table, a pipe separates cells even inside a code span, so pipes in table cells
 * must be escaped. Outside of tables the backslash would be shown, so use
 * `wrapInCodeSpan` there.
 */
export function wrapInCodeSpanForTableCell(content: string) {
    const escaped = content.replace(/\\/g, "\\\\").replace(/\|/g, "\\|");
    return wrapInCodeSpan(escaped);
}
