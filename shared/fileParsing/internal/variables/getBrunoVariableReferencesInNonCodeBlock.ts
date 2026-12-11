import {
    BrunoVariableReference,
    BrunoVariableType,
    getPatternForVarsReadReferenceInNonCodeBlock,
    isDictionaryBlockSimpleField,
    ItemType,
    Position,
    Range,
    RequestFileBlockName,
    TextDocumentHelper,
    getVariableTypeAndScopeForScriptVars,
    VariableReferenceType,
    VariableScopeSectionKind,
} from "../../..";
import { ParsedBlockContent } from "../bruFormat/getBlockContent";

export function getBrunoVariableReferencesInNonCodeBlock(
    fullDocumentHelper: TextDocumentHelper,
    dataForSearchingVariableReferences: {
        itemType: ItemType;
    },
    parsedBlock: {
        content: ParsedBlockContent;
        contentRange: Range;
        name: string;
    },
): BrunoVariableReference[] {
    const writeReferences = getWriteReferences(
        parsedBlock,
        dataForSearchingVariableReferences,
    );

    // The values of post-response vars are expressions, so they cannot read variables by name.
    return parsedBlock.name == RequestFileBlockName.PostResponseVars
        ? writeReferences
        : getReadReferences(
              fullDocumentHelper,
              parsedBlock.contentRange,
          ).concat(writeReferences);
}

export function getReadReferences(
    fullDocumentHelper: TextDocumentHelper,
    contentRange: Range,
) {
    const matches = Array.from(
        fullDocumentHelper
            .getText(contentRange)
            .matchAll(
                new RegExp(getPatternForVarsReadReferenceInNonCodeBlock(), "g"),
            ),
    );

    if (matches.length == 0) {
        return [];
    }

    return matches
        .map((match) => {
            const matchingText = match[0];
            const variableStartOffsetWithinMatch = 2;
            const variableName = matchingText.substring(
                matchingText.indexOf("{{") + variableStartOffsetWithinMatch,
                matchingText.indexOf("}}"),
            );
            const variableStartPositionInFullDocument =
                fullDocumentHelper.getPositionForOffset(
                    // The offset is relative to the start of the line, so ranges that don't start at the beginning of a line need to be considered.
                    new Position(contentRange.start.line, 0),
                    contentRange.start.character +
                        match.index +
                        variableStartOffsetWithinMatch,
                );

            return variableStartPositionInFullDocument
                ? {
                      variableName,
                      variableNameRange: new Range(
                          variableStartPositionInFullDocument,
                          new Position(
                              variableStartPositionInFullDocument.line,
                              variableStartPositionInFullDocument.character +
                                  variableName.length,
                          ),
                      ),
                      referenceType: VariableReferenceType.Read, // In non-code blocks, variables can not be set.
                      variableType: BrunoVariableType.Unknown, // In non-code blocks, variables can only be accessed by name, not by any specific type.
                  }
                : undefined;
        })
        .filter((v) => v != undefined);
}

function getWriteReferences(
    parsedBlock: {
        content: ParsedBlockContent;
        name: string;
    },
    dataForSearchingVariableReferences: {
        itemType: ItemType;
    },
): BrunoVariableReference[] {
    const { content: blockContent, name: blockName } = parsedBlock;
    const { itemType } = dataForSearchingVariableReferences;

    if (
        !(
            [
                RequestFileBlockName.PreRequestVars,
                RequestFileBlockName.PostResponseVars,
            ] as string[]
        ).includes(blockName) ||
        !Array.isArray(blockContent)
    ) {
        return [];
    }

    const activeFields = blockContent
        .filter((field) => isDictionaryBlockSimpleField(field))
        .filter(({ disabled }) => !disabled);

    const kind =
        blockName == RequestFileBlockName.PreRequestVars
            ? VariableScopeSectionKind.PreRequestVars
            : VariableScopeSectionKind.PostResponseVars;

    return activeFields.map(({ key, keyRange }) => ({
        referenceType: VariableReferenceType.Write,
        variableName: key,
        variableNameRange: keyRange,
        ...getVariableTypeAndScopeForScriptVars(kind, itemType),
    }));
}
