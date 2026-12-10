import { isMap, isScalar, isSeq, visit } from "yaml";
import { Range, TextDocumentHelper } from "../../..";
import { parseYamlDocumentWithPlaceholder } from "./parseYamlDocumentWithPlaceholder";

/**
 * Determines the name of the variable (an item of a `variables` sequence), whose definition contains the given range.
 * Disabled variables are considered as well.
 *
 * Incomplete text in the range (e.g. an unclosed `{{`) is tolerated.
 * The range needs to be within a single line.
 */
export function getNameOfYamlVariableContainingRange(
    docHelper: TextDocumentHelper,
    range: Range,
) {
    const { document } = parseYamlDocumentWithPlaceholder(docHelper, range);
    const offset = docHelper.getOffsetForPosition(range.start);
    let result: string | undefined;

    visit(document, {
        Pair(_, { key, value }) {
            if (!isScalar(key) || key.value != VARIABLES_KEY || !isSeq(value)) {
                return undefined;
            }

            const name = value.items
                .filter(isMap)
                .find(
                    ({ range }) =>
                        range && range[0] <= offset && offset <= range[1],
                )
                ?.get("name");

            if (typeof name != "string") {
                return undefined;
            }

            result = name;
            return visit.BREAK;
        },
    });

    return result;
}

const VARIABLES_KEY = "variables";
