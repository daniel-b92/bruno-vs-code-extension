/** Escapes the text, so that it is shown literally within a line of Markdown. */
export function escapeMarkdown(text: string) {
    return toSingleLine(text).replace(/[\\`*_{}[\]()<>#+\-.!|~&]/g, "\\$&");
}

export function inlineCode(text: string) {
    const content = toSingleLine(text);
    const delimiter = "`".repeat(getLongestBacktickSequence(content) + 1);
    const padding = content.startsWith("`") || content.endsWith("`") ? " " : "";

    return `${delimiter}${padding}${content}${padding}${delimiter}`;
}

export function codeBlock(content: string, language = "") {
    // The content must not be able to close the block, so the fence has to be longer than any sequence within it.
    const fence = "`".repeat(
        Math.max(3, getLongestBacktickSequence(content) + 1),
    );

    return `${fence}${language}\n${content}\n${fence}`;
}

function toSingleLine(text: string) {
    return text.replace(/\s*[\r\n]+\s*/g, " ");
}

function getLongestBacktickSequence(text: string) {
    return Math.max(
        0,
        ...(text.match(/`+/g) ?? []).map((sequence) => sequence.length),
    );
}
