import {
    getUrlFieldFromMethodBlock,
    getValidDictionaryBlocksWithName,
    RequestFileBlockName,
    getQueryParamsFromUrl,
    getExpectedUrlQueryParamsForQueryParamsBlock,
    getUrlSubstringForQueryParams,
    splitUrlFragment,
    Block,
    isDictionaryBlockSimpleField,
    Range,
    Position,
} from "@global_shared";
import { TextEdit } from "vscode-languageserver";

/**
 * Makes the query params of the URL match the enabled entries of the query params block.
 * If the query params block is missing, all query params are removed from the URL.
 * The fragment (`#...`) of the URL is kept, and the query params are written before it.
 * The URL is not updated if the name or value of an enabled entry contains a `#`,
 * since it would be read as the start of the fragment (it would have to be written as `%23`).
 */
export function updateUrlToMatchQueryParams(
    blocks: Block[],
): TextEdit | TextEdit[] {
    const urlField = getUrlFieldFromMethodBlock(blocks);
    const allQueryParamsBlocks = blocks.filter(
        ({ name }) => name == RequestFileBlockName.QueryParams,
    );
    const validQueryParamsBlocks = getValidDictionaryBlocksWithName(
        blocks,
        RequestFileBlockName.QueryParams,
    );
    const queryParamsBlockFields =
        validQueryParamsBlocks.length == 1
            ? validQueryParamsBlocks[0].content
            : [];

    if (
        !urlField ||
        urlField.disabled ||
        !isDictionaryBlockSimpleField(urlField) ||
        allQueryParamsBlocks.length > 1 ||
        // An invalid query params block must not be treated like a missing one.
        validQueryParamsBlocks.length != allQueryParamsBlocks.length ||
        !queryParamsBlockFields.every((field) =>
            isDictionaryBlockSimpleField(field),
        ) ||
        queryParamsBlockFields.some(
            (field) =>
                isDictionaryBlockSimpleField(field) &&
                !field.disabled &&
                (field.key.includes("#") || field.value.includes("#")),
        )
    ) {
        return [];
    }

    const queryParamsFromUrl = getQueryParamsFromUrl(urlField.value);
    // Without a query params block, there are no fields and therefore all query params are removed from the URL.
    const queryParamsFromQueryParamsBlock =
        getExpectedUrlQueryParamsForQueryParamsBlock(queryParamsBlockFields);

    if (
        (!queryParamsFromUrl && queryParamsFromQueryParamsBlock.size > 0) ||
        (queryParamsFromUrl &&
            queryParamsFromUrl.toString() !=
                queryParamsFromQueryParamsBlock.toString())
    ) {
        const { urlWithoutFragment } = splitUrlFragment(urlField.value);
        const queryParamsIndex = urlWithoutFragment.indexOf("?");
        // Only the query params are replaced, so that the fragment after them is kept.
        // Without query params, the new ones are inserted before the fragment.
        const startChar =
            urlField.valueRange.start.character +
            (queryParamsIndex >= 0
                ? queryParamsIndex
                : urlWithoutFragment.length);
        const endChar =
            urlField.valueRange.start.character + urlWithoutFragment.length;

        return TextEdit.replace(
            new Range(
                new Position(urlField.valueRange.start.line, startChar),
                new Position(urlField.valueRange.start.line, endChar),
            ),
            `${getUrlSubstringForQueryParams(queryParamsFromQueryParamsBlock)}`,
        );
    }

    return [];
}
