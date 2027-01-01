/**
 * Escapes the text, so that it is shown literally within a line of Markdown.
 * Surrounding whitespace is removed, since e.g. bold text must not end with a space.
 */
export function escapeMarkdown(text: string) {
    return (
        toSingleLine(text)
            .trim()
            // Colons are included, since URLs would be turned into links (with the backslashes of the other escaped characters) otherwise.
            .replace(/[\\`*_{}[\]()<>#+\-.!|~&:]/g, "\\$&")
    );
}

export function toSingleLine(text: string) {
    return text.replace(/\s*[\r\n]+\s*/g, " ");
}
