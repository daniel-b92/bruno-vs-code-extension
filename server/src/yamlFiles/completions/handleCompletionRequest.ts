import {
    AssertionMapProperty,
    BrunoFileType,
    FileInfoProperty,
    getCommonAssertionExpressions,
    getNameOfYamlVariableContainingRange,
    getYamlCursorContext,
    isBrunoFileType,
    hasVariableSupport,
    isCodeSection,
    isInsideSingleQuotedYamlScalar,
    isStartOfYamlPlainScalar,
    Logger,
    RequestFileRuntimeProperty,
    TextDocumentHelper,
    TopLevelEnvironmentFileProperty,
    TopLevelRequestFileProperty,
    VariableReferenceType,
    VariableScopeSectionKind,
    YamlCursorContext,
} from "@global_shared";
import { CompletionItem, CompletionItemKind } from "vscode-languageserver";
import {
    LanguageRequestWithTestEnvironmentInfo,
    TypedCollection,
} from "../../shared";
import { getSequenceValueCompletion } from "../../shared/getSequenceValueCompletion";
import { getTagCompletions } from "../../shared/getTagCompletions";
import { getAvailableEnvironmentNamesForExtends } from "../../shared/getAvailableEnvironmentNamesForExtends";
import { getCompletionsForReadOnlyVariablesInNonCodeSection } from "../../shared/variables/getCompletionsForReadOnlyVariablesInNonCodeSection";
import { getCompletionsForVariableInCodeSection } from "../../shared/variables/getCompletionsForVariableInCodeSection";
import { getCompletionsForWriteOnlyVariablesInNonCodeSection } from "../../shared/variables/getCompletionsForWriteOnlyVariablesInNonCodeSection";
import { VariableSectionRequest } from "../../shared/variables/interfaces";
import { isAtBrunoCallInExpression } from "../../shared/variables/isAtBrunoCallInExpression";
import { getVariableSectionRequest } from "../shared/getVariableSectionRequest";
import { getYamlFileTypeForEditorContent } from "../shared/getYamlFileTypeForEditorContent";
import { getKeyCompletions } from "./getKeyCompletions";
import { getOAuth2FlowValueCompletions } from "./getOAuth2FlowValueCompletions";
import { isOnlyKind } from "./renderYamlKeys";

export async function handleCompletionRequest({
    baseRequest,
    collection,
    itemProvider,
    configuredEnvironmentName,
    logger,
}: LanguageRequestWithTestEnvironmentInfo): Promise<
    CompletionItem[] | undefined
> {
    const { documentHelper, position, token, filePath } = baseRequest;
    const cachedItemType = collection
        .getStoredDataForPath(filePath)
        ?.item.getItemType();

    if (!cachedItemType || !isBrunoFileType(cachedItemType)) {
        return undefined;
    }

    const itemType = getYamlFileTypeForEditorContent(
        cachedItemType,
        documentHelper.getText(),
    );

    const variableRequest = getVariableSectionRequest(
        baseRequest,
        collection,
        itemType,
        logger,
    );

    if (variableRequest) {
        const { kind } = variableRequest.file.sectionContainingPosition;

        if (
            isCodeSection(kind) ||
            isAtBrunoCallInExpression(
                variableRequest.file.sectionContainingPosition,
                position,
            )
        ) {
            // Within code sections and `bru.*` calls, only variables are relevant.
            return getCompletionsForVariableInCodeSection(
                variableRequest,
                configuredEnvironmentName,
            );
        }

        if (
            hasVariableSupport(kind) &&
            // The values of post-response vars are expressions, so they cannot read variables by name.
            kind != VariableScopeSectionKind.PostResponseVars &&
            !isAtNameOfPreRequestVariable(variableRequest, itemType)
        ) {
            const variableCompletions =
                getCompletionsForReadOnlyVariablesInNonCodeSection(
                    variableRequest,
                    configuredEnvironmentName,
                    (rangeOfVariable) =>
                        isStartOfYamlPlainScalar(
                            documentHelper,
                            rangeOfVariable,
                        ),
                    (position) =>
                        isInsideSingleQuotedYamlScalar(
                            documentHelper,
                            position,
                        ),
                    (rangeOfVariable) =>
                        kind == VariableScopeSectionKind.PreRequestVars
                            ? getNameOfYamlVariableContainingRange(
                                  documentHelper,
                                  rangeOfVariable,
                              )
                            : undefined,
                );

            if (variableCompletions.length > 0) {
                return variableCompletions;
            }
        }
    }

    const context = getYamlCursorContext({
        docHelper: documentHelper,
        fileType: itemType,
        position,
    });

    if (token.isCancellationRequested) {
        addLogEntryForCancellation(logger);
        return undefined;
    }

    if (!context) {
        return undefined;
    }

    switch (context.kind) {
        case "key": {
            const items = getKeyCompletions(context, {
                docHelper: documentHelper,
                fileType: itemType,
                getDefaultValue: (path) =>
                    isPath(path, [
                        TopLevelRequestFileProperty.Info,
                        FileInfoProperty.Seq,
                    ])
                        ? getSequenceValueCompletion(
                              collection,
                              filePath,
                              itemType,
                          )?.toString()
                        : undefined,
                isCancellationRequested: () => token.isCancellationRequested,
            });

            if (!items) {
                addLogEntryForCancellation(logger);
            }
            return items;
        }
        case "value": {
            const variableNameCompletions = variableRequest
                ? getCompletionsForVariableNameValue(
                      context,
                      variableRequest,
                      configuredEnvironmentName,
                  )
                : undefined;
            if (variableNameCompletions) {
                return variableNameCompletions;
            }

            return getValueCompletions(context, {
                docHelper: documentHelper,
                fileType: itemType,
                filePath,
                collection,
            });
        }
        case "sequenceValue":
            return isPath(context.path, [
                TopLevelRequestFileProperty.Info,
                FileInfoProperty.Tags,
            ])
                ? getTagCompletions({
                      itemProvider,
                      collection,
                      filePath,
                      alreadyDefinedTags: context.existingValues,
                  })
                : undefined;
    }
}

function isAtNameOfPreRequestVariable(
    {
        request: { documentHelper, position },
        file: {
            sectionContainingPosition: { kind, variableReferences },
        },
    }: VariableSectionRequest,
    itemType: BrunoFileType,
) {
    if (kind != VariableScopeSectionKind.PreRequestVars) {
        return false;
    }

    if (
        variableReferences.some(
            ({ referenceType, variableNameRange }) =>
                referenceType == VariableReferenceType.Write &&
                variableNameRange.contains(position),
        )
    ) {
        return true;
    }

    // There are no references for the names of disabled variables.
    const context = getYamlCursorContext({
        docHelper: documentHelper,
        fileType: itemType,
        position,
    });

    return (
        context?.kind == "value" &&
        getKindOfScriptVariableNamePath(context.path) == kind
    );
}

/**
 * Suggests the variable names that are read in scripts for the names of script variables (`variables[].name` and `actions[].variable.name`).
 *
 * @returns `undefined`, if the cursor is not at the name of a script variable.
 */
function getCompletionsForVariableNameValue(
    {
        path,
        replaceRange,
        isMissingSpaceAfterColon,
    }: Extract<YamlCursorContext, { kind: "value" }>,
    variableRequest: VariableSectionRequest,
    configuredEnvironment?: string,
): CompletionItem[] | undefined {
    const expectedKind = getKindOfScriptVariableNamePath(path);
    const section =
        variableRequest.file.sectionContainingPosition.kind == expectedKind
            ? variableRequest.file.sectionContainingPosition
            : variableRequest.file.allSections.find(
                  ({ kind }) => kind == expectedKind,
              );

    if (!section) {
        return undefined;
    }

    return getCompletionsForWriteOnlyVariablesInNonCodeSection(
        {
            ...variableRequest,
            file: {
                ...variableRequest.file,
                sectionContainingPosition: section,
            },
        },
        {
            variableRange: replaceRange,
            alreadyDefinedNames: section.variableReferences
                .filter(
                    ({ referenceType, variableNameRange }) =>
                        // Variables that are only read in the section (e.g. in `value`) are not defined by it.
                        referenceType == VariableReferenceType.Write &&
                        variableNameRange.start.line !=
                            replaceRange.start.line &&
                        // Variables that are set via `bru.*` calls in expressions are not defined by an entry of the section.
                        !section.expressionRanges?.some((range) =>
                            range.contains(variableNameRange.start),
                        ),
                )
                .map(({ variableName }) => variableName),
            getTextEdit: (variableName, rangeToReplace) => ({
                range: rangeToReplace,
                newText: isMissingSpaceAfterColon
                    ? ` ${variableName}`
                    : variableName,
            }),
        },
        configuredEnvironment,
    );
}

function getKindOfScriptVariableNamePath(path: string[]) {
    const [secondLast, last] = path.slice(-2);

    if (last != "name") {
        return undefined;
    }
    if (secondLast == "variables") {
        return VariableScopeSectionKind.PreRequestVars;
    }
    return secondLast == "variable"
        ? VariableScopeSectionKind.PostResponseVars
        : undefined;
}

async function getValueCompletions(
    context: Extract<YamlCursorContext, { kind: "value" }>,
    {
        docHelper,
        fileType,
        filePath,
        collection,
    }: {
        docHelper: TextDocumentHelper;
        fileType: BrunoFileType;
        filePath: string;
        collection: TypedCollection;
    },
): Promise<CompletionItem[] | undefined> {
    const { path, keyInfo, replaceRange, isMissingSpaceAfterColon } = context;
    const toItem = (value: string): CompletionItem => ({
        label: value,
        kind: CompletionItemKind.Value,
        textEdit: {
            range: replaceRange,
            newText: isMissingSpaceAfterColon ? ` ${value}` : value,
        },
    });

    if (
        isPath(path, [TopLevelRequestFileProperty.Info, FileInfoProperty.Seq])
    ) {
        const sequence = getSequenceValueCompletion(
            collection,
            filePath,
            fileType,
        );
        return sequence === undefined ? [] : [toItem(sequence.toString())];
    }

    if (
        fileType == BrunoFileType.EnvironmentFile &&
        isPath(path, [TopLevelEnvironmentFileProperty.Extends])
    ) {
        return getAvailableEnvironmentNamesForExtends(filePath, collection).map(
            toItem,
        );
    }

    if (
        isPath(path, [
            TopLevelRequestFileProperty.Runtime,
            RequestFileRuntimeProperty.Assertions,
            AssertionMapProperty.Expression,
        ])
    ) {
        return getCommonAssertionExpressions().map(toItem);
    }

    if (!keyInfo) {
        return undefined;
    }

    const flowCompletions = getOAuth2FlowValueCompletions(context, {
        docHelper,
        fileType,
        toItem,
    });
    if (flowCompletions) {
        return flowCompletions;
    }

    if (keyInfo.allowedValues) {
        return keyInfo.allowedValues.map(toItem);
    }

    return isOnlyKind(keyInfo.valueKinds, "boolean")
        ? ["true", "false"].map(toItem)
        : undefined;
}

function isPath(actual: string[], expected: string[]) {
    return (
        actual.length == expected.length &&
        actual.every((segment, i) => segment == expected[i])
    );
}

function addLogEntryForCancellation(logger?: Logger) {
    logger?.debug(
        `Cancellation requested for completion provider for 'yaml' language.`,
    );
}
