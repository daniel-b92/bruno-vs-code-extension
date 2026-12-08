import {
    BrunoVariableReference,
    BrunoVariableType,
    Logger,
    VariableReferenceType,
} from "@global_shared";
import { Hover, MarkupContent } from "vscode-languageserver";
import { getHoverContentForStaticEnvVariables, wrapInCodeSpan } from "..";
import {
    VariableSectionRequest,
    EquivalentVariableReferencesFromOtherFiles,
    MatchingDynamicVariables,
    StaticScriptVariableReference,
} from "./interfaces";
import { includesMultipleDistinctVariableTypes } from "./includesMultipleDistinctVariableTypes";
import { getAllVariableReferences } from "./getAllVariableReferences";
import { getHoverContentForStaticDefinitionsOfReadByName } from "./getHoverContentForStaticDefinitionsOfReadByName";

export function getHoverForBrunoVariable(
    fullRequest: VariableSectionRequest,
    variableReference: BrunoVariableReference,
    configuredEnvironmentName?: string,
): Hover | undefined {
    const {
        request: { token },
        logger,
    } = fullRequest;
    const { variableName, variableType, referenceType } = variableReference;

    const allRefs = getAllVariableReferences(fullRequest, variableReference, {
        configuredEnvironment: configuredEnvironmentName,
        variableNameForFiltering: variableName,
        includeDeleteReferences: true,
    });

    if (!allRefs) {
        return undefined;
    }

    if (token.isCancellationRequested) {
        addLogEntryForCancellation(logger);
        return undefined;
    }

    const {
        staticReferences: {
            fromEnvironmentFiles,
            fromGlobalEnvironmentFiles,
            fromScriptVariableBlocks,
        },
        dynamicReferences,
    } = allRefs;

    const staticRefsForScriptVariables = fromScriptVariableBlocks.filter(
        ({
            mostRelevantReference: {
                reference: { variableName: n },
            },
        }) => n == variableName,
    );
    const dynamicRefsWithinSameFile = dynamicReferences.withinSameFile.filter(
        ({ variableReference: { variableName: name } }) => name == variableName,
    );
    const dynamicRefsFromOtherFiles = dynamicReferences.fromOtherFiles.filter(
        ({
            mostRelevantReference: {
                reference: { variableName: n },
            },
        }) => n == variableName,
    );

    const hasDynamicReferences =
        dynamicRefsWithinSameFile.length > 0 ||
        dynamicRefsFromOtherFiles.length > 0;
    const contentForDynamicReferences = !hasDynamicReferences
        ? undefined
        : getContentForDynamicReferences(
              {
                  fromSameFile: dynamicRefsWithinSameFile,
                  fromOtherFiles: dynamicRefsFromOtherFiles,
              },
              variableType,
          );

    const isReadByName =
        variableType == BrunoVariableType.Unknown &&
        referenceType == VariableReferenceType.Read;
    const contentForStaticReferences = isReadByName
        ? getHoverContentForStaticDefinitionsOfReadByName({
              scriptVariables: staticRefsForScriptVariables,
              environmentMatches: fromEnvironmentFiles,
              globalEnvironmentMatches: fromGlobalEnvironmentFiles,
              environmentChain: configuredEnvironmentName
                  ? [
                        configuredEnvironmentName,
                        ...fullRequest.file.collection.getEnvironmentInheritanceChain(
                            configuredEnvironmentName,
                        ),
                    ]
                  : undefined,
          })
        : [
              getHoverContentForStaticEnvVariables(fromEnvironmentFiles),
              getHoverContentForStaticEnvVariables(fromGlobalEnvironmentFiles, {
                  isGlobal: true,
              }),
          ]
              .filter((content) => content !== undefined)
              .join(getLineBreak().repeat(2))
              .concat(
                  getContentForStaticScriptVarsReferences(
                      staticRefsForScriptVariables,
                      referenceType,
                  ) ?? "",
              );

    // Runtime variables have a higher precedence than all persisted definitions.
    const isMaybeOverriddenAtRuntime =
        isReadByName &&
        [
            ...dynamicRefsWithinSameFile.map(
                ({ variableReference }) => variableReference,
            ),
            ...dynamicRefsFromOtherFiles.flatMap(
                ({ mostRelevantReference, otherMatchingReferences }) =>
                    [mostRelevantReference, ...otherMatchingReferences].map(
                        ({ reference }) => reference,
                    ),
            ),
        ].some(
            (reference) =>
                reference.referenceType == VariableReferenceType.Write &&
                reference.variableType == BrunoVariableType.Runtime,
        );
    const noteForRuntimeOverride =
        isMaybeOverriddenAtRuntime && contentForStaticReferences
            ? `${getLineBreak().repeat(2)}_May be overridden at runtime by the dynamic references above._`
            : "";

    const resultingMarkdownString: MarkupContent | undefined =
        contentForDynamicReferences && contentForStaticReferences
            ? {
                  kind: "markdown",
                  value: contentForDynamicReferences.concat(
                      "--------------------------",
                      getLineBreak(),
                      contentForStaticReferences,
                      noteForRuntimeOverride,
                  ),
              }
            : contentForDynamicReferences
              ? {
                    kind: "markdown",
                    value: contentForDynamicReferences,
                }
              : contentForStaticReferences
                ? { kind: "markdown", value: contentForStaticReferences }
                : undefined;

    return resultingMarkdownString
        ? { contents: resultingMarkdownString }
        : undefined;
}

export function getContentForStaticScriptVarsReferences(
    references: EquivalentVariableReferencesFromOtherFiles<StaticScriptVariableReference>[],
    sourceReferenceType: VariableReferenceType,
) {
    if (references.length == 0) {
        return undefined;
    }

    const lineBreak = getLineBreak();
    const tableHeader = "| file | section |".concat(
        lineBreak,
        "| :--------------- | :----------------: |",
        lineBreak,
    );

    return "**Static scripting variable references".concat(
        sourceReferenceType == VariableReferenceType.Write
            ? " (will be overwritten)"
            : "",
        ":**",
        lineBreak,
        tableHeader,
        references
            .map(
                ({
                    mostRelevantReference: {
                        path: { relativeToSourceFile },
                        sectionName,
                    },
                    otherMatchingReferences,
                }) => {
                    const textForFileColumn = relativeToSourceFile.concat(
                        otherMatchingReferences.length > 0
                            ? ` [+ ${otherMatchingReferences.length} others]`
                            : "",
                    );

                    return `| ${wrapInCodeSpan(textForFileColumn)} | ${wrapInCodeSpan(sectionName)} |`;
                },
            )
            .join(lineBreak),
        lineBreak,
        lineBreak,
    );
}

function getContentForDynamicReferences(
    { fromSameFile, fromOtherFiles }: MatchingDynamicVariables,
    sourceFileVariableType: BrunoVariableType,
) {
    if (fromSameFile.length == 0 && fromOtherFiles.length == 0) {
        return undefined;
    }

    const lineBreak = getLineBreak();
    const displayVariableType =
        includesMultipleDistinctVariableTypes({
            fromSameFile,
            fromOtherFiles,
        }) || sourceFileVariableType == BrunoVariableType.Unknown;
    const tableHeader = "| file | section | reference type |".concat(
        displayVariableType ? "variable type |" : "",
        `${lineBreak} | :--------------- | :----------------: | :----------------: |`,
        displayVariableType ? ":----------------: |" : "",
        lineBreak,
    );

    return "**Dynamic references:**".concat(
        lineBreak,
        tableHeader,
        fromSameFile
            .map(
                ({
                    blockName,
                    variableReference: { referenceType, variableType },
                }) =>
                    `| ${wrapInCodeSpan(".")} | ${wrapInCodeSpan(blockName)} | ${wrapInCodeSpan(referenceType)} | ${displayVariableType ? `${wrapInCodeSpan(variableType)} |` : ""}`,
            )
            .join(lineBreak),
        fromSameFile.length > 0 ? lineBreak : "",
        fromOtherFiles
            .map(
                ({
                    mostRelevantReference: {
                        path: { relativeToSourceFile },
                        reference: { referenceType, variableType },
                    },
                    otherMatchingReferences,
                }) =>
                    `| ${wrapInCodeSpan(relativeToSourceFile.concat(otherMatchingReferences.length > 0 ? ` [+ ${otherMatchingReferences.length} others]` : ""))} | ${wrapInCodeSpan("-")} | ${wrapInCodeSpan(referenceType)} | ${displayVariableType ? `${wrapInCodeSpan(variableType)} |` : ""}`,
            )
            .join(lineBreak),
        lineBreak,
        lineBreak,
    );
}

function addLogEntryForCancellation(logger?: Logger) {
    logger?.debug(`Cancellation requested for hover provider.`);
}

function getLineBreak() {
    return "\n";
}
