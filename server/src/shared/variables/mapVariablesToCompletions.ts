import {
    VariableReferenceType,
    Range,
    LineBreakType,
    BrunoVariableType,
} from "@global_shared";
import {
    VariableSpecificRequestData,
    groupReferencesByName,
    mapStaticEnvVariablesToCompletions,
    ReferenceFromOwnFileDetails,
} from "..";
import {
    CompletionItem,
    CompletionItemKind,
    TextEdit,
} from "vscode-languageserver";
import { StaticEnvVariablesForCompletion } from "../environmentVariables/staticEnvVariableCompletionUtils";
import {
    EquivalentVariableReferencesFromOtherFiles,
    MatchingDynamicVariables,
    StaticScriptVariableReference,
} from "./interfaces";
import { determineUsedStaticDefinition } from "./determineUsedStaticDefinition";
import {
    describeStaticScriptVariable,
    getStaticScriptVariableLevel,
    sortByPrecedence,
} from "./staticScriptVariablePrecedence";

export type GetTextEditForVariableCompletion = (
    variableName: string,
    rangeToReplace: Range,
    lineBreak: LineBreakType,
) => TextEdit;

export function mapVariablesToCompletions(
    matchingReferences: {
        staticEnvVariables: StaticEnvVariablesForCompletion[];
        /** Variables from the global environments of the Bruno workspace of the collection. */
        staticGlobalEnvVariables?: StaticEnvVariablesForCompletion[];
        staticScriptVariables?: EquivalentVariableReferencesFromOtherFiles<StaticScriptVariableReference>[];
        /** The configured environment and the ones it inherits from (nearest first). `undefined` if no environment is configured. Used for deciding whether environment variables override collection variables. */
        environmentChain?: string[];
        dynamicVariables: MatchingDynamicVariables;
    },
    requestData: VariableSpecificRequestData,
    getTextEditForCompletion?: GetTextEditForVariableCompletion,
) {
    const {
        staticEnvVariables,
        staticGlobalEnvVariables,
        staticScriptVariables,
        environmentChain,
        dynamicVariables,
    } = matchingReferences;
    const resultsForDynamicVariables = mapDynamicVariables(
        requestData,
        dynamicVariables,
        {
            prefixForSortText: "a",
            getTextEditForCompletion,
        },
    );

    // For reads by name, all levels are relevant, so the items additionally show the level.
    const mapScriptVariables =
        requestData.variableType == BrunoVariableType.Unknown
            ? (...args: Parameters<typeof mapStaticScriptVariables>) =>
                  mapStaticScriptVariablesForReadsByName(
                      ...args,
                      staticEnvVariables,
                      environmentChain,
                  )
            : mapStaticScriptVariables;

    const resultsForStaticScriptVariables = staticScriptVariables
        ? mapScriptVariables(
              requestData,
              filterOutStaticScriptVariablesWithDynamicReferences(
                  staticScriptVariables,
                  dynamicVariables,
              ),
              {
                  // Display static script variables below dynamic ones, but above static environment variables.
                  prefixForSortText: "b",
                  getTextEditForCompletion,
              },
          )
        : [];

    const resultsForStaticEnvVariables = mapStaticEnvVariablesToCompletions(
        requestData,
        filterOutStaticVariablesWithDynamicReferences(
            staticEnvVariables,
            dynamicVariables,
        ),
        // Display static environment variables below dynamic ones and static script variables.
        {
            prefixForSortText: "c",
            getTextEditForCompletion,
        },
    );

    const resultsForGlobalEnvVariables = staticGlobalEnvVariables
        ? mapStaticEnvVariablesToCompletions(
              requestData,
              filterOutStaticVariablesWithDynamicReferences(
                  staticGlobalEnvVariables,
                  dynamicVariables,
              ),
              // Display global environment variables below the ones of the collection's environments, since they have a lower precedence at runtime.
              {
                  prefixForSortText: "d",
                  getTextEditForCompletion,
                  isGlobal: true,
              },
          )
        : [];

    return resultsForDynamicVariables.concat(
        resultsForStaticScriptVariables,
        resultsForStaticEnvVariables,
        resultsForGlobalEnvVariables,
    );
}

function mapStaticScriptVariables(
    {
        variable: { start, end },
        functionType: sourceReferenceType,
        documentLineBreak,
    }: VariableSpecificRequestData,
    allReferences: EquivalentVariableReferencesFromOtherFiles<StaticScriptVariableReference>[],
    modifications: {
        prefixForSortText: string;
        getTextEditForCompletion?: GetTextEditForVariableCompletion;
    },
): CompletionItem[] {
    const { prefixForSortText, getTextEditForCompletion } = modifications;

    return allReferences.map(
        ({
            mostRelevantReference: {
                path: { relativeToSourceFile: relativePath },
                indirectionLevel,
                reference: { variableName },
                sectionName,
            },
        }) => {
            return {
                label: variableName,
                labelDetails: {
                    description: withDeleteMarker(
                        sourceReferenceType,
                        relativePath == "."
                            ? `Section ${sectionName}`
                            : relativePath,
                    ),
                },
                kind: CompletionItemKind.Constant,
                detail:
                    sourceReferenceType == VariableReferenceType.Write
                        ? `WARNING: Will overwrite static script variable.`
                        : undefined,
                sortText: getSortText(
                    prefixForSortText,
                    variableName,
                    indirectionLevel,
                ),
                textEdit: getTextEditForCompletion
                    ? getTextEditForCompletion(
                          variableName,
                          new Range(start, end),
                          documentLineBreak,
                      )
                    : undefined,
            };
        },
    );
}

/**
 * Creates one item per variable name, for the definition that Bruno uses among the request, folder and collection variables.
 * Collection variables are skipped if the configured environment overrides them, since the environment variable is offered instead.
 */
function mapStaticScriptVariablesForReadsByName(
    {
        variable: { start, end },
        functionType: sourceReferenceType,
        documentLineBreak,
    }: VariableSpecificRequestData,
    allReferences: EquivalentVariableReferencesFromOtherFiles<StaticScriptVariableReference>[],
    modifications: {
        prefixForSortText: string;
        getTextEditForCompletion?: GetTextEditForVariableCompletion;
    },
    staticEnvVariables: StaticEnvVariablesForCompletion[],
    environmentChain: string[] | undefined,
): CompletionItem[] {
    const { prefixForSortText, getTextEditForCompletion } = modifications;
    const variableNames = new Set(
        allReferences.map(
            ({ mostRelevantReference: { reference } }) =>
                reference.variableName,
        ),
    );

    return Array.from(variableNames).flatMap((variableName) => {
        const definitions = allReferences.filter(
            ({ mostRelevantReference: { reference } }) =>
                reference.variableName == variableName,
        );
        const [used, ...overridden] = sortByPrecedence(definitions);
        const usedDefinition = determineUsedStaticDefinition({
            scriptVariables: definitions,
            environmentMatches: staticEnvVariables
                .filter(({ matchingVariableKeys }) =>
                    matchingVariableKeys.includes(variableName),
                )
                .map(({ environmentFile, environmentName }) => ({
                    file: environmentFile,
                    environmentName,
                })),
            globalEnvironmentMatches: [],
            environmentChain,
        });

        if (usedDefinition?.level == "environment") {
            return [];
        }

        const level = `${getStaticScriptVariableLevel(used)} variable`;

        const item: CompletionItem = {
            label: variableName,
            labelDetails: {
                description: withDeleteMarker(
                    sourceReferenceType,
                    used.definingFile == "."
                        ? level
                        : `${level} · ${used.definingFile}`,
                ),
            },
            kind: CompletionItemKind.Constant,
            detail:
                usedDefinition?.level == "dependsOnEnvironment"
                    ? "May be overridden by the variable of the selected environment."
                    : overridden.length == 0
                      ? undefined
                      : `Overrides ${overridden.map((ref) => describeStaticScriptVariable(ref)).join(" and ")}.`,
            sortText: getSortText(
                prefixForSortText,
                variableName,
                used.indirectionLevel,
            ),
            textEdit: getTextEditForCompletion
                ? getTextEditForCompletion(
                      variableName,
                      new Range(start, end),
                      documentLineBreak,
                  )
                : undefined,
        };

        return [item];
    });
}

function mapDynamicVariables(
    requestData: VariableSpecificRequestData,
    { fromSameFile, fromOtherFiles }: MatchingDynamicVariables,
    modifications: {
        prefixForSortText: string;
        getTextEditForCompletion?: GetTextEditForVariableCompletion;
    },
) {
    const groupedRefs = groupReferencesByName({ fromSameFile, fromOtherFiles });

    return groupedRefs
        .map((ref) => {
            if (
                ref.hasReferenceInOwnFile &&
                ref.detailsForOwnFileRefs != undefined
            ) {
                return getCompletionForRefsWithinOwnFile(
                    requestData,
                    {
                        ...ref,
                        detailsForOwnFileRefs: ref.detailsForOwnFileRefs,
                    },
                    modifications,
                );
            }

            if (ref.referencesFromOtherFiles != undefined) {
                return getCompletionForRefsFromOnlyOtherFiles(
                    requestData,
                    {
                        ...ref,
                        referencesFromOtherFiles: ref.referencesFromOtherFiles,
                    },
                    modifications,
                );
            }

            return undefined;
        })
        .filter((v) => v != undefined);
}

function getCompletionForRefsWithinOwnFile(
    {
        variable: { start, end },
        functionType,
        documentLineBreak,
    }: VariableSpecificRequestData,
    groupedReferences: {
        variableName: string;
        referenceType: VariableReferenceType;
        detailsForOwnFileRefs: ReferenceFromOwnFileDetails;
        referencesFromOtherFiles?: EquivalentVariableReferencesFromOtherFiles;
    },
    modifications: {
        prefixForSortText: string;
        getTextEditForCompletion?: GetTextEditForVariableCompletion;
    },
): CompletionItem {
    const { prefixForSortText, getTextEditForCompletion } = modifications;
    const {
        detailsForOwnFileRefs: {
            blockName,
            allDistinctBlocks,
            hasDuplicateReferences,
            totalNumberOfReferences: numberOfRefsWithinFile,
        },
        referenceType,
        variableName,
        referencesFromOtherFiles,
    } = groupedReferences;

    const totalNumberOfReferences =
        numberOfRefsWithinFile +
        (referencesFromOtherFiles?.otherMatchingReferences.length ?? -1) +
        1;

    return {
        label: variableName,
        labelDetails: {
            description: withDeleteMarker(
                functionType,
                hasDuplicateReferences && allDistinctBlocks.length > 1
                    ? `Sections '${allDistinctBlocks.join("','")}'`
                    : `Section '${blockName}'`,
            ),
        },
        kind: getKind(referenceType),
        detail:
            !hasDuplicateReferences && referencesFromOtherFiles == undefined
                ? undefined
                : `${totalNumberOfReferences} relevant references in ${allDistinctBlocks.length > 1 ? `sections ${JSON.stringify(allDistinctBlocks)}` : `section '${blockName}'`}.`.concat(
                      referencesFromOtherFiles == undefined
                          ? ""
                          : ` and in ${referencesFromOtherFiles.otherMatchingReferences.length + 1} other file(s)`,
                  ),
        sortText: getSortText(prefixForSortText, variableName, 0, blockName),
        textEdit: getTextEditForCompletion
            ? getTextEditForCompletion(
                  variableName,
                  new Range(start, end),
                  documentLineBreak,
              )
            : undefined,
    };
}

function getCompletionForRefsFromOnlyOtherFiles(
    {
        variable: { start, end },
        functionType,
        documentLineBreak,
    }: VariableSpecificRequestData,
    groupedReferences: {
        variableName: string;
        referenceType: VariableReferenceType;
        referencesFromOtherFiles: EquivalentVariableReferencesFromOtherFiles;
    },
    modifications: {
        prefixForSortText: string;
        getTextEditForCompletion?: GetTextEditForVariableCompletion;
    },
): CompletionItem {
    const {
        referenceType,
        variableName,
        referencesFromOtherFiles: {
            mostRelevantReference,
            otherMatchingReferences,
        },
    } = groupedReferences;
    const { prefixForSortText, getTextEditForCompletion } = modifications;

    return {
        label: variableName,
        labelDetails: {
            description: withDeleteMarker(
                functionType,
                `${mostRelevantReference.path.relativeToSourceFile}`,
            ),
        },
        kind: getKind(referenceType),
        detail:
            otherMatchingReferences.length == 0
                ? undefined
                : `Relevant reference(s) in ${otherMatchingReferences.length} other file(s).`,
        sortText: getSortText(
            prefixForSortText,
            variableName,
            mostRelevantReference.indirectionLevel,
        ),
        textEdit: getTextEditForCompletion
            ? getTextEditForCompletion(
                  variableName,
                  new Range(start, end),
                  documentLineBreak,
              )
            : undefined,
    };
}

function filterOutStaticVariablesWithDynamicReferences(
    matchingStaticEnvVariables: StaticEnvVariablesForCompletion[],
    matchingDynamicVariables: MatchingDynamicVariables,
) {
    const allVariableNamesFromDynamicReferences =
        getAllVariableNamesFromDynamicReferences(matchingDynamicVariables);

    return matchingStaticEnvVariables.map((definition) => ({
        ...definition,
        matchingVariableKeys: definition.matchingVariableKeys.filter(
            (key) => !allVariableNamesFromDynamicReferences.includes(key),
        ),
    }));
}

function filterOutStaticScriptVariablesWithDynamicReferences(
    staticScriptVariables: EquivalentVariableReferencesFromOtherFiles<StaticScriptVariableReference>[],
    matchingDynamicVariables: MatchingDynamicVariables,
) {
    const allVariableNamesFromDynamicReferences =
        getAllVariableNamesFromDynamicReferences(matchingDynamicVariables);

    return staticScriptVariables.filter(
        ({
            mostRelevantReference: {
                reference: { variableName },
            },
        }) => !allVariableNamesFromDynamicReferences.includes(variableName),
    );
}

function getAllVariableNamesFromDynamicReferences(
    matchingDynamicEnvVariables: MatchingDynamicVariables,
) {
    return matchingDynamicEnvVariables.fromSameFile
        .map(({ variableReference: { variableName } }) => variableName)
        .concat(
            matchingDynamicEnvVariables.fromOtherFiles.map(
                ({
                    mostRelevantReference: {
                        reference: { variableName },
                    },
                }) => variableName,
            ),
        );
}

function getKind(referenceType: VariableReferenceType) {
    return referenceType == VariableReferenceType.Read
        ? CompletionItemKind.Field
        : CompletionItemKind.Function;
}

/**
 * Marks the description of items for delete functions.
 * The label itself must stay unchanged because it is inserted into the document.
 */
function withDeleteMarker(
    sourceReferenceType: VariableReferenceType,
    description: string,
) {
    return sourceReferenceType == VariableReferenceType.Delete
        ? `⚠ Delete · ${description}`
        : description;
}

function getSortText(
    prefixForSortText: string,
    variableName: string,
    indirectionLevel: number,
    blockName?: string,
) {
    return `${prefixForSortText ?? ""}_${indirectionLevel}_${variableName}${blockName ?? ""}`;
}
