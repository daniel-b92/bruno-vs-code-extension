import {
    Block,
    EnvironmentFileBlockName,
    hasVariableSupport,
    isScriptVarsSection,
    getPossibleMethodBlocks,
    isAuthBlock,
    isBrunoFileType,
    isDictionaryBlockField,
    isDictionaryBlockSimpleField,
    Position,
    RequestFileBlockName,
    SettingsFileSpecificBlock,
    getActiveKeysUsedInOtherLines,
    getKeyRangeContainingPosition,
    BrunoFileType,
    getActiveSimpleFieldFromDictionaryBlockIfExistsOnce,
    MetaBlockKey,
    VariableScopeSectionKind,
} from "@global_shared";
import { CompletionItem } from "vscode-languageserver";
import {
    LanguageFeatureBaseRequest,
    TypedCollection,
    TypedCollectionItemProvider,
} from "../../shared";
import {
    BlockRequestWithAdditionalData,
    toVariableSectionRequest,
} from "../shared/interfaces";
import { VariableSectionRequest } from "../../shared/variables/interfaces";
import { getCompletionsForVariableInCodeSection } from "../../shared/variables/getCompletionsForVariableInCodeSection";
import { isAtBrunoCallInExpression } from "../../shared/variables/isAtBrunoCallInExpression";
import { getCompletionsForReadOnlyVariablesInNonCodeSection } from "../../shared/variables/getCompletionsForReadOnlyVariablesInNonCodeSection";
import { getCompletionsForWriteOnlyVariablesInNonCodeSection } from "../../shared/variables/getCompletionsForWriteOnlyVariablesInNonCodeSection";
import { getMetaBlockContentCompletions } from "./dictionaryBlocks/specificBlocks/getMetaBlockContentCompletions";
import { getMethodBlockContentCompletions } from "./dictionaryBlocks/specificBlocks/getMethodBlockContentCompletions";
import { getAuthBlockContentCompletions } from "./dictionaryBlocks/specificBlocks/getAuthBlockContentCompletions";
import { getSettingsBlockContentCompletions } from "./dictionaryBlocks/specificBlocks/getSettingsBlockContentCompletions";
import { getGrpcBodyBlockContentCompletions } from "./dictionaryBlocks/specificBlocks/getGrpcBodyBlockContentCompletions";
import { getWsBodyBlockContentCompletions } from "./dictionaryBlocks/specificBlocks/getWsBodyBlockContentCompletions";
import { getAssertBlockContentCompletions } from "./dictionaryBlocks/specificBlocks/getAssertBlockContentCompletions";
import { getAuthModeBlockContentCompletions } from "./dictionaryBlocks/specificBlocks/getAuthModeBlockContentCompletions";
import { getTextEditForKey } from "./dictionaryBlocks/generic/getTextEditForKey";

export async function getCompletionsForNonCodeBlock(
    fullRequest: BlockRequestWithAdditionalData<Block>,
    itemProvider: TypedCollectionItemProvider,
    configuredEnvironment?: string,
): Promise<CompletionItem[] | undefined> {
    const {
        request: baseRequest,
        file: { blockContainingPosition, allBlocks, collection },
    } = fullRequest;

    const variableRequest = toVariableSectionRequest(fullRequest);
    const { sectionContainingPosition } = variableRequest.file;

    if (
        isAtBrunoCallInExpression(
            sectionContainingPosition,
            baseRequest.position,
        )
    ) {
        return getCompletionsForVariableInCodeSection(
            variableRequest,
            configuredEnvironment,
        );
    }

    const { kind: sectionKind } = sectionContainingPosition;
    const blockHasVariableSupport = hasVariableSupport(sectionKind);
    // The keys of script variable blocks set variables. Only the values of pre-request vars can read variables by name.
    const isPositionInValueOfPreRequestVar =
        sectionKind == VariableScopeSectionKind.PreRequestVars &&
        getKeyRangeContainingPosition(
            baseRequest.position,
            blockContainingPosition,
        ) == undefined &&
        !isInKeyOfDisabledField(baseRequest.position, blockContainingPosition);
    const supportsOnlyWriteOnlyVars =
        isScriptVarsSection(sectionKind) && !isPositionInValueOfPreRequestVar;

    return (
        (await getBlockSpecificCompletions(
            itemProvider,
            baseRequest,
            allBlocks,
            blockContainingPosition,
            collection,
        )) ?? []
    ).concat(
        !blockHasVariableSupport
            ? []
            : supportsOnlyWriteOnlyVars
              ? getCompletionsForBlockWithWriteOnlyVariables(
                    variableRequest,
                    blockContainingPosition,
                    configuredEnvironment,
                )
              : getCompletionsForReadOnlyVariablesInNonCodeSection(
                    variableRequest,
                    configuredEnvironment,
                    // Quoting is only relevant for Yaml.
                    () => false,
                    () => false,
                    ({ start }) =>
                        getNameOfVariableWithValueAtPosition(
                            start,
                            blockContainingPosition,
                        ),
                ),
    );
}

function isInKeyOfDisabledField(position: Position, { content }: Block) {
    return (
        Array.isArray(content) &&
        content.some(
            (field) =>
                isDictionaryBlockField(field) &&
                field.disabled &&
                field.keyRange.contains(position),
        )
    );
}

function getNameOfVariableWithValueAtPosition(
    position: Position,
    { name, content }: Block,
) {
    const blocksDefiningVariables: string[] = [
        RequestFileBlockName.PreRequestVars,
        EnvironmentFileBlockName.Vars,
    ];

    return blocksDefiningVariables.includes(name) && Array.isArray(content)
        ? content
              .filter((field) => isDictionaryBlockSimpleField(field))
              .find(({ valueRange }) => valueRange.contains(position))?.key
        : undefined;
}

function getCompletionsForBlockWithWriteOnlyVariables(
    variableRequest: VariableSectionRequest,
    block: Block,
    configuredEnvironment?: string,
) {
    const {
        request: { position },
    } = variableRequest;

    return getCompletionsForWriteOnlyVariablesInNonCodeSection(
        variableRequest,
        {
            variableRange: getKeyRangeContainingPosition(position, block),
            alreadyDefinedNames: getActiveKeysUsedInOtherLines(
                position.line,
                block,
            ),
            getTextEdit: (variableName, rangeToReplace, lineBreak) =>
                getTextEditForKey(
                    lineBreak,
                    rangeToReplace,
                    variableName,
                    true,
                ),
        },
        configuredEnvironment,
    );
}

async function getBlockSpecificCompletions(
    itemProvider: TypedCollectionItemProvider,
    request: LanguageFeatureBaseRequest,
    allBlocks: Block[],
    blockContainingPosition: Block,
    collection?: TypedCollection,
) {
    const { name: blockName } = blockContainingPosition;
    const itemType = collection
        ? collection.getStoredDataForPath(request.filePath)?.item.getItemType()
        : undefined;

    if (!itemType) {
        return undefined;
    }

    if (blockName == RequestFileBlockName.Meta && isBrunoFileType(itemType)) {
        return await getMetaBlockContentCompletions(
            itemProvider,
            request,
            blockContainingPosition,
            itemType,
            collection,
        );
    }
    if ((getPossibleMethodBlocks() as string[]).includes(blockName)) {
        return getMethodBlockContentCompletions(
            request,
            allBlocks,
            blockContainingPosition,
        );
    }
    if (isAuthBlock(blockName)) {
        return getAuthBlockContentCompletions(request, blockContainingPosition);
    }
    if (blockName == RequestFileBlockName.Settings) {
        return getSettingsBlockContentCompletions(
            request,
            blockContainingPosition,
            getActiveSimpleFieldFromDictionaryBlockIfExistsOnce(
                allBlocks,
                RequestFileBlockName.Meta,
                MetaBlockKey.Type,
            )?.value,
        );
    }
    if (blockName == RequestFileBlockName.WsBody) {
        return getWsBodyBlockContentCompletions(
            request,
            blockContainingPosition,
        );
    }
    if (blockName == RequestFileBlockName.GrpcBody) {
        return getGrpcBodyBlockContentCompletions(
            request,
            blockContainingPosition,
        );
    }
    if (blockName == RequestFileBlockName.Assertions) {
        return getAssertBlockContentCompletions(
            request,
            blockContainingPosition,
        );
    }
    if (blockName == SettingsFileSpecificBlock.AuthMode) {
        return getAuthModeBlockContentCompletions(
            request,
            allBlocks,
            blockContainingPosition,
            itemType == BrunoFileType.CollectionSettingsFile,
        );
    }
    return [];
}
