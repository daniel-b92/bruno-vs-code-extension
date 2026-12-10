import {
    BrunoVariableReference,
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
    getVariableTypesOverriding,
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
        /** The relevant environment and the ones it inherits from (nearest first). `undefined` if it is not known. Used for deciding whether environment variables override collection variables. */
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
    } = matchingReferences;
    // For reads by name, all levels are relevant, so the items additionally show the level.
    const isReadByName = requestData.variableType == BrunoVariableType.Unknown;
    const dynamicVariables = isReadByName
        ? filterOutDynamicReferencesOverriddenByStaticDefinitions(
              matchingReferences.dynamicVariables,
              staticScriptVariables ?? [],
              staticEnvVariables,
              environmentChain,
          )
        : matchingReferences.dynamicVariables;
    const resultsForDynamicVariables = mapDynamicVariables(
        requestData,
        dynamicVariables,
        {
            prefixForSortText: "a",
            getTextEditForCompletion,
        },
    );

    const mapScriptVariables = isReadByName
        ? (...args: Parameters<typeof mapStaticScriptVariables>) =>
              mapStaticScriptVariablesForReadsByName(
                  ...args,
                  staticEnvVariables,
                  staticGlobalEnvVariables ?? [],
                  environmentChain,
              )
        : mapStaticScriptVariables;

    const scriptVariablesToOffer = staticScriptVariables
        ? isReadByName
            ? filterOutScriptVariablesOverriddenByDynamicReferences(
                  staticScriptVariables,
                  dynamicVariables,
              )
            : filterOutStaticScriptVariablesWithDynamicReferences(
                  staticScriptVariables,
                  dynamicVariables,
              )
        : [];
    const resultsForStaticScriptVariables = mapScriptVariables(
        requestData,
        scriptVariablesToOffer,
        {
            // Display static script variables below dynamic ones, but above static environment variables.
            prefixForSortText: "b",
            getTextEditForCompletion,
        },
    );

    // For reads by name, each name is offered by the definition with the highest precedence. It is only offered multiple times if the used definition depends on the selected environment.
    const namesOfOfferedVariables = new Set(
        isReadByName ? resultsForStaticScriptVariables.map(getLabel) : [],
    );
    const environmentVariablesToOffer = withoutKeys(
        isReadByName
            ? filterOutEnvironmentVariablesOverriddenByDynamicReferences(
                  staticEnvVariables,
                  dynamicVariables,
                  environmentChain,
              )
            : filterOutStaticVariablesWithDynamicReferences(
                  staticEnvVariables,
                  dynamicVariables,
              ),
        namesOfOfferedVariables,
    );
    if (isReadByName && environmentChain) {
        // A global variable is only hidden by environments that Bruno uses. Without a configured environment, it may still be the used one.
        environmentVariablesToOffer
            .filter(({ environmentName }) =>
                environmentChain.includes(environmentName),
            )
            .flatMap(({ matchingVariableKeys }) => matchingVariableKeys)
            .forEach((name) => namesOfOfferedVariables.add(name));
    }

    const environmentItems = mapStaticEnvVariablesToCompletions(
        requestData,
        environmentVariablesToOffer,
        // Display static environment variables below dynamic ones and static script variables.
        {
            prefixForSortText: "c",
            getTextEditForCompletion,
        },
    );
    const resultsForStaticEnvVariables = isReadByName
        ? withOverriddenDefinitionsInDetail(
              environmentItems,
              staticScriptVariables ?? [],
              environmentVariablesToOffer,
              staticGlobalEnvVariables ?? [],
              environmentChain,
          )
        : environmentItems;

    const resultsForGlobalEnvVariables = staticGlobalEnvVariables
        ? mapStaticEnvVariablesToCompletions(
              requestData,
              withoutKeys(
                  filterOutStaticVariablesWithDynamicReferences(
                      staticGlobalEnvVariables,
                      dynamicVariables,
                  ),
                  namesOfOfferedVariables,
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
 * The environment and global environment variables that the offered definition overrides are only mentioned in its details.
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
    staticGlobalEnvVariables: StaticEnvVariablesForCompletion[],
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
        const environmentMatches = getDefinitionsOf(
            variableName,
            staticEnvVariables,
        );
        const usedDefinition = determineUsedStaticDefinitionForName(
            definitions,
            environmentMatches,
            environmentChain,
        );

        if (usedDefinition?.level == "environment") {
            return [];
        }

        const level = `${getStaticScriptVariableLevel(used)} variable`;
        const overriddenGlobalVariable = getOverriddenGlobalVariable(
            variableName,
            staticGlobalEnvVariables,
        );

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
                    ? [
                          "May be overridden by the variable of the selected environment.",
                          getDetailForOverriddenDefinitions(
                              overriddenGlobalVariable,
                          ),
                      ]
                          .filter((text) => text != undefined)
                          .join(" ")
                    : getDetailForOverriddenDefinitions([
                          ...overridden
                              .map((ref) => describeStaticScriptVariable(ref))
                              // If a file defines the variable multiple times, the definitions have the same description.
                              .filter(
                                  (description) =>
                                      description !=
                                      describeStaticScriptVariable(used),
                              ),
                          ...getOverriddenEnvironmentNames(
                              environmentMatches,
                              environmentChain,
                          ).map(
                              (name) =>
                                  `the variable of the environment '${name}'`,
                          ),
                          ...overriddenGlobalVariable,
                      ]),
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

/**
 * For reads by name, mentions the collection and global variables that an environment variable overrides,
 * if the variable is defined in the configured environment or one that it inherits from.
 */
function withOverriddenDefinitionsInDetail(
    environmentItems: CompletionItem[],
    scriptVariables: EquivalentVariableReferencesFromOtherFiles<StaticScriptVariableReference>[],
    staticEnvVariables: StaticEnvVariablesForCompletion[],
    staticGlobalEnvVariables: StaticEnvVariablesForCompletion[],
    environmentChain: string[] | undefined,
) {
    return environmentItems.map((item) => {
        const { label: variableName } = item;
        const definitions = scriptVariables.filter(
            ({ mostRelevantReference: { reference } }) =>
                reference.variableName == variableName,
        );

        if (
            determineUsedStaticDefinitionForName(
                definitions,
                getDefinitionsOf(variableName, staticEnvVariables),
                environmentChain,
            )?.level != "environment"
        ) {
            return item;
        }

        const detail = getDetailForOverriddenDefinitions([
            // Request and folder variables would override the environment variable, so only collection variables are left.
            ...sortByPrecedence(definitions).map((ref) =>
                describeStaticScriptVariable(ref),
            ),
            ...getOverriddenGlobalVariable(
                variableName,
                staticGlobalEnvVariables,
            ),
        ]);

        return detail ? { ...item, detail } : item;
    });
}

function determineUsedStaticDefinitionForName(
    scriptVariables: EquivalentVariableReferencesFromOtherFiles<StaticScriptVariableReference>[],
    environmentMatches: StaticEnvVariablesForCompletion[],
    environmentChain: string[] | undefined,
) {
    return determineUsedStaticDefinition({
        scriptVariables,
        environmentMatches: environmentMatches.map(
            ({ environmentFile, environmentName }) => ({
                file: environmentFile,
                environmentName,
            }),
        ),
        globalEnvironmentMatches: [],
        environmentChain,
    });
}

function getDefinitionsOf(
    variableName: string,
    definitions: StaticEnvVariablesForCompletion[],
) {
    return definitions.filter(({ matchingVariableKeys }) =>
        matchingVariableKeys.includes(variableName),
    );
}

function getOverriddenGlobalVariable(
    variableName: string,
    staticGlobalEnvVariables: StaticEnvVariablesForCompletion[],
) {
    return getDefinitionsOf(variableName, staticGlobalEnvVariables).length > 0
        ? ["the global environment variable"]
        : [];
}

function getDetailForOverriddenDefinitions(descriptions: string[]) {
    return descriptions.length == 0
        ? undefined
        : `Overrides ${Array.from(new Set(descriptions)).join(" and ")}.`;
}

function getOverriddenEnvironmentNames(
    environmentMatches: StaticEnvVariablesForCompletion[],
    environmentChain: string[] | undefined,
) {
    return environmentMatches
        .map(({ environmentName }) => environmentName)
        .filter((name) => isRelevantEnvironment(name, environmentChain));
}

/** Without a configured environment, all environments are relevant, otherwise only the configured one and the ones it inherits from. */
function isRelevantEnvironment(
    environmentName: string,
    environmentChain: string[] | undefined,
) {
    return !environmentChain || environmentChain.includes(environmentName);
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
    /** If given, only dynamic references of these variable types hide the static definitions. */
    relevantDynamicVariableTypes?: BrunoVariableType[],
) {
    const allVariableNamesFromDynamicReferences =
        getAllVariableNamesFromDynamicReferences(
            matchingDynamicVariables,
            relevantDynamicVariableTypes,
        );

    return matchingStaticEnvVariables.map((definition) => ({
        ...definition,
        matchingVariableKeys: definition.matchingVariableKeys.filter(
            (key) => !allVariableNamesFromDynamicReferences.includes(key),
        ),
    }));
}

/** For reads by name, variables of an environment that Bruno may use are only hidden by the writes that override them. */
function filterOutEnvironmentVariablesOverriddenByDynamicReferences(
    staticEnvVariables: StaticEnvVariablesForCompletion[],
    dynamicVariables: MatchingDynamicVariables,
    environmentChain: string[] | undefined,
) {
    return staticEnvVariables.flatMap((definition) =>
        filterOutStaticVariablesWithDynamicReferences(
            [definition],
            dynamicVariables,
            isRelevantEnvironment(definition.environmentName, environmentChain)
                ? getVariableTypesOverriding("environment")
                : undefined,
        ),
    );
}

function withoutKeys(
    definitions: StaticEnvVariablesForCompletion[],
    namesToRemove: Set<string>,
) {
    return definitions.map((definition) => ({
        ...definition,
        matchingVariableKeys: definition.matchingVariableKeys.filter(
            (key) => !namesToRemove.has(key),
        ),
    }));
}

function getLabel({ label }: CompletionItem) {
    return label;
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

/** For reads by name, writes in scripts are irrelevant if Bruno uses a persisted definition with a higher precedence. */
function filterOutDynamicReferencesOverriddenByStaticDefinitions(
    { fromSameFile, fromOtherFiles }: MatchingDynamicVariables,
    staticScriptVariables: EquivalentVariableReferencesFromOtherFiles<StaticScriptVariableReference>[],
    staticEnvVariables: StaticEnvVariablesForCompletion[],
    environmentChain: string[] | undefined,
): MatchingDynamicVariables {
    const isRelevant = ({
        variableName,
        variableType,
    }: BrunoVariableReference) => {
        const definitions = staticScriptVariables.filter(
            ({ mostRelevantReference: { reference } }) =>
                reference.variableName == variableName,
        );
        const used = determineUsedStaticDefinitionForName(
            definitions,
            getDefinitionsOf(variableName, staticEnvVariables),
            environmentChain,
        );
        // If the used definition depends on the environment, a collection variable is the one with the lowest precedence that Bruno may use.
        const lowestLevel =
            used?.level != "dependsOnEnvironment"
                ? used?.level
                : definitions.length > 0
                  ? "collection"
                  : undefined;

        return (
            lowestLevel == undefined ||
            getVariableTypesOverriding(lowestLevel).includes(variableType)
        );
    };

    return {
        fromSameFile: fromSameFile.filter(({ variableReference }) =>
            isRelevant(variableReference),
        ),
        fromOtherFiles: fromOtherFiles.filter(
            ({ mostRelevantReference: { reference } }) => isRelevant(reference),
        ),
    };
}

/** For reads by name, a variable is only hidden if a write overrides its definition with the highest precedence. */
function filterOutScriptVariablesOverriddenByDynamicReferences(
    staticScriptVariables: EquivalentVariableReferencesFromOtherFiles<StaticScriptVariableReference>[],
    dynamicVariables: MatchingDynamicVariables,
) {
    return staticScriptVariables.filter(
        ({
            mostRelevantReference: {
                reference: { variableName },
            },
        }) => {
            const [used] = sortByPrecedence(
                staticScriptVariables.filter(
                    ({ mostRelevantReference: { reference } }) =>
                        reference.variableName == variableName,
                ),
            );

            return !getAllVariableNamesFromDynamicReferences(
                dynamicVariables,
                getVariableTypesOverriding(getStaticScriptVariableLevel(used)),
            ).includes(variableName);
        },
    );
}

function getAllVariableNamesFromDynamicReferences(
    matchingDynamicEnvVariables: MatchingDynamicVariables,
    relevantVariableTypes?: BrunoVariableType[],
) {
    return matchingDynamicEnvVariables.fromSameFile
        .map(({ variableReference }) => variableReference)
        .concat(
            matchingDynamicEnvVariables.fromOtherFiles.map(
                ({ mostRelevantReference: { reference } }) => reference,
            ),
        )
        .filter(
            ({ variableType }) =>
                !relevantVariableTypes ||
                relevantVariableTypes.includes(variableType),
        )
        .map(({ variableName }) => variableName);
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
