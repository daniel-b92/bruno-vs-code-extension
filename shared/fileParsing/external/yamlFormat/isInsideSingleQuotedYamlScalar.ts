import { parseDocument, Scalar, visit } from "yaml";
import { Position, TextDocumentHelper } from "../../..";

/**
 * Checks whether the given position is within a single-quoted Yaml scalar (`'...'`), where a single quote would end the string.
 * A string that is not closed yet (e.g. while typing) is detected as well, if the position is at its end.
 */
export function isInsideSingleQuotedYamlScalar(
    docHelper: TextDocumentHelper,
    position: Position,
) {
    const text = docHelper.getText();
    const offset = docHelper.getOffsetForPosition(position);
    const document = parseDocument(text);
    const hasUnclosedString = document.errors.some(
        ({ code }) => code == "MISSING_CHAR",
    );
    let result = false;

    visit(document, {
        Scalar(_, { type, range }) {
            if (range && type == Scalar.QUOTE_SINGLE) {
                const [start, end] = range;
                const isClosed = end - start > 1 && text.charAt(end - 1) == "'";

                result =
                    offset > start &&
                    (offset < end ||
                        (offset == end && hasUnclosedString && !isClosed));
            }
            return result ? visit.BREAK : undefined;
        },
    });

    return result;
}
