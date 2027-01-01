import { getParamFields, ParamField } from "./getParamFields";
import {
    getUrlFieldFromMethodBlock,
    RequestFileBlockName,
    Block,
    getDefaultIndentationForDictionaryBlockFields,
    DictionaryBlock,
    isBlockDictionaryBlock,
    isDictionaryBlockSimpleField,
    TextDocumentHelper,
    Range,
    Position,
    LineBreakType,
    getQueryParamEntriesFromUrl,
    getKeyStringForDictionaryBlock,
} from "@global_shared";
import { TextEdit } from "vscode-languageserver";
import {
    insertNewBlockAfterMethodBlock,
    removeBlock,
} from "./dictionaryBlockEdits";

/**
 * Counterpart to `updateUrlToMatchQueryParams`: Makes the enabled entries of the query params block match the URL.
 * Disabled entries are kept, since they are not part of the URL.
 */
export function updateQueryParamsBlockToMatchUrl(
    docHelper: TextDocumentHelper,
    blocks: Block[],
): TextEdit[] {
    const urlField = getUrlFieldFromMethodBlock(blocks);
    // Not using `getValidDictionaryBlocksWithName` here, since that would ignore invalid blocks and an additional block would be inserted next to them.
    const queryParamsBlocks = blocks.filter(
        ({ name }) => name == RequestFileBlockName.QueryParams,
    );

    const block = queryParamsBlocks[0];
    const fields =
        !block || (Array.isArray(block.content) && !block.content.length)
            ? []
            : isBlockDictionaryBlock(block)
              ? getParamFields(block.content)
              : undefined;

    if (
        !urlField ||
        urlField.disabled ||
        !isDictionaryBlockSimpleField(urlField) ||
        queryParamsBlocks.length > 1 ||
        !fields
    ) {
        return [];
    }

    const lineBreak = docHelper.getMostUsedLineBreak() ?? LineBreakType.Lf;
    const enabledFields = fields.filter(({ disabled }) => !disabled);
    const annotations = new Map<string, string[]>();
    for (const { key, startLine, keyRange } of enabledFields) {
        const prefix = docHelper.getText(
            new Range(
                new Position(startLine, 0),
                new Position(keyRange.start.line, 0),
            ),
        );
        const occurrences = annotations.get(key) ?? [];
        occurrences.push(prefix);
        annotations.set(key, occurrences);
    }

    const indent = " ".repeat(getDefaultIndentationForDictionaryBlockFields());
    const linesForUrlParams = getQueryParamEntriesFromUrl(urlField.value).map(
        ([key, value]) => {
            const prefix = annotations.get(key)?.shift() ?? "";
            return (
                prefix +
                indent +
                getKeyStringForDictionaryBlock(key) +
                ": " +
                value +
                lineBreak
            );
        },
    );

    if (queryParamsBlocks.length == 0) {
        return linesForUrlParams.length > 0
            ? [
                  insertNewBlockAfterMethodBlock(
                      blocks,
                      RequestFileBlockName.QueryParams,
                      linesForUrlParams,
                      lineBreak,
                  ),
              ]
            : [];
    }

    const queryParamsBlock = queryParamsBlocks[0] as DictionaryBlock;

    // Empty dictionary blocks are invalid, so the block needs to be removed if no entries would be left.
    if (
        linesForUrlParams.length == 0 &&
        enabledFields.length == fields.length
    ) {
        return [removeBlock(docHelper, queryParamsBlock)];
    }

    return replaceEnabledFields(
        queryParamsBlock,
        enabledFields,
        linesForUrlParams.join(""),
    );
}

function replaceEnabledFields(
    queryParamsBlock: DictionaryBlock,
    enabledFields: ParamField[],
    newContent: string,
) {
    if (enabledFields.length == 0) {
        return newContent.length > 0
            ? [
                  TextEdit.insert(
                      new Position(queryParamsBlock.contentRange.end.line, 0),
                      newContent,
                  ),
              ]
            : [];
    }

    const rangesToReplace = enabledFields.map(
        ({ startLine, valueRange }) =>
            new Range(
                new Position(startLine, 0),
                new Position(valueRange.end.line + 1, 0),
            ),
    );

    // The new entries take the place of the first enabled field, all other enabled fields are removed.
    return rangesToReplace.map((range, index) =>
        index == 0 ? TextEdit.replace(range, newContent) : TextEdit.del(range),
    );
}
