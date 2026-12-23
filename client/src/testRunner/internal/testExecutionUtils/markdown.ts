import { pathToFileURL } from "url";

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

export function inlineCode(text: string) {
    const content = toSingleLine(text);
    const delimiter = "`".repeat(getLongestBacktickSequence(content) + 1);
    const padding = content.startsWith("`") || content.endsWith("`") ? " " : "";

    return `${delimiter}${padding}${content}${padding}${delimiter}`;
}

export function fileLink(absolutePath: string, label: string, line?: number) {
    // Parentheses are not encoded in file URLs, but would end the link.
    const url = pathToFileURL(absolutePath)
        .toString()
        .replace(/\(/g, "%28")
        .replace(/\)/g, "%29");

    return `[${escapeMarkdown(label)}](${url}${line ? `#L${line}` : ""})`;
}

/**
 * Known VS Code bug: A test message with code blocks can be cut off in the Test Results view, until the view is resized.
 * VS Code measures the height of the message before the code blocks are rendered: https://github.com/microsoft/vscode/issues/294223
 *
 * There is deliberately no workaround. HTML blocks would be rendered in time, but lose the syntax highlighting
 * and either don't wrap long lines (`<pre>`) or change the whitespace of copied text (`<br>` and `&nbsp;`).
 */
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
    // The sequences are not passed to a single `Math.max` call, since too many arguments exceed the maximum call stack size.
    return (text.match(/`+/g) ?? []).reduce(
        (longest, { length }) => Math.max(longest, length),
        0,
    );
}
