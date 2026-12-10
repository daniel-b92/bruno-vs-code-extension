import { Range, TextDocumentHelper } from "../../..";
import { parseYamlDocument } from "./parseYamlDocument";

/**
 * Parses the document after replacing the given range with a placeholder word.
 * That way, incomplete text in the range (e.g. an unclosed `{{`) does not affect how the rest of the document is parsed.
 * Offsets up to the start of the range are the same as in the original text.
 * The range needs to be within a single line.
 */
export function parseYamlDocumentWithPlaceholder(
    docHelper: TextDocumentHelper,
    { start, end }: Range,
) {
    return parseYamlDocument(
        docHelper.getFullTextWithReplacement(
            {
                lineIndex: start.line,
                startCharIndex: start.character,
                endCharIndex: end.character,
            },
            PLACEHOLDER,
        ),
    );
}

const PLACEHOLDER = "x";
