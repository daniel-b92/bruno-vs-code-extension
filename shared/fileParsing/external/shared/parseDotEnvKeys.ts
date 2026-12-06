import { Position, Range } from "../../..";

export interface DotEnvKey {
    key: string;
    keyRange: Range;
}

/**
 * Matches one definition in a `.env` file. It follows the line rules of the `dotenv` package (which Bruno uses to read the file):
 * An optional `export ` prefix, the separator `=` or `:` (the latter only if followed by whitespace), quoted values (also across multiple lines)
 * and trailing comments.
 *
 * The groups are not needed for the values, since values are deliberately never read (they can contain secrets).
 */
const DOT_ENV_LINE_PATTERN =
    /^(\s*(?:export\s+)?)([\w.-]+)(?:\s*=\s*?|:\s+?)(?:\s*'(?:\\'|[^'])*'|\s*"(?:\\"|[^"])*"|\s*`(?:\\`|[^`])*`|[^#\r\n]+)?\s*(?:#.*)?$/gm;

/**
 * Returns the keys that are defined in the content of a `.env` file. Values are not returned.
 *
 * If a key is defined multiple times, it is only returned once (the last definition wins, like in `dotenv`).
 */
export function parseDotEnvKeys(content: string): DotEnvKey[] {
    // Keeps the line numbers and the characters within a line unchanged.
    const normalizedContent = content.replace(/\r\n?/g, "\n");
    const lineStartOffsets = getLineStartOffsets(normalizedContent);
    const keys = new Map<string, DotEnvKey>();

    for (const match of normalizedContent.matchAll(DOT_ENV_LINE_PATTERN)) {
        const [, prefix, key] = match;
        const keyStart = getPosition(
            lineStartOffsets,
            match.index + prefix.length,
        );

        keys.set(key, {
            key,
            keyRange: new Range(
                keyStart,
                new Position(keyStart.line, keyStart.character + key.length),
            ),
        });
    }

    return [...keys.values()];
}

function getLineStartOffsets(content: string) {
    const offsets = [0];

    for (let i = 0; i < content.length; i++) {
        if (content[i] == "\n") {
            offsets.push(i + 1);
        }
    }

    return offsets;
}

function getPosition(lineStartOffsets: number[], offset: number) {
    let line = lineStartOffsets.length - 1;

    while (lineStartOffsets[line] > offset) {
        line--;
    }

    return new Position(line, offset - lineStartOffsets[line]);
}
