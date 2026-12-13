import {
    BrunoFileType,
    BrunoVariableReference,
    BrunoVariableType,
    getMatchingDefinitionsFromEnvFiles,
    getScriptSectionsForPreRequestVars,
    getVariableTypeAndScopeForScriptVars,
    isCodeSection,
    ItemType,
    Logger,
    normalizePath,
    VariableReferenceType,
    VariableScopeSectionKind,
} from "@global_shared";
import {
    VariableSectionRequest,
    VariableReferenceFromOtherFile,
} from "./interfaces";
import { getDynamicVariableReferencesWithinFile } from "./getDynamicVariableReferencesWithinFile";
import { getDynamicVariableReferencesFromOtherFiles } from "./getDynamicVariableReferencesFromOtherFiles";
import { getMatchingStaticScriptVariableReferences } from "./getMatchingStaticScriptVariableReferences";
import { filterDynamicReferences } from "./filterDynamicReferences";
import { dirname, relative } from "path";
import { areReferencesEquivalentForLanguageFeatures } from "./areReferencesEquivalentForLanguageFeatures";

export function getAllVariableReferences(
    fullRequest: VariableSectionRequest,
    sourceReference: {
        referenceType: VariableReferenceType;
        variableType: BrunoVariableType;
    },
    environmentVarsParams: {
        configuredEnvironment?: string;
        variableNameForFiltering?: string;
        /** Deletions are useful for hovers, but should not suggest new writes. */
        includeDeleteReferences?: boolean;
    },
) {
    const {
        file: { sectionContainingPosition, collection },
        request: baseRequest,
        logger,
    } = fullRequest;
    const { token, filePath } = baseRequest;
    const {
        variableNameForFiltering,
        configuredEnvironment,
        includeDeleteReferences = false,
    } = environmentVarsParams;
    const includeReference = (reference: BrunoVariableReference) =>
        includeDeleteReferences ||
        reference.referenceType != VariableReferenceType.Delete;
    const { referenceType, variableType } = sourceReference;
    const { kind: sourceSectionKind } = sectionContainingPosition;

    if (
        sourceSectionKind == VariableScopeSectionKind.PreRequestVars &&
        referenceType != VariableReferenceType.Read
    ) {
        // The keys in pre-request vars sections set variables.
        // So the only relevant variable references for them are in the sections that can read the variables that are set within the source section.
        // Reads by name in the values (e.g. `{{baseUrl}}`) are handled like reads in any other non-code section.
        // (Post-response vars are runtime variables, so they are handled like any other dynamic variable.)
        const refs = getVariableRefsForPreRequestVarsSection(
            // Assertions and post-response vars can only read these variables via `bru.*` calls in their expressions.
            getScriptSectionsForPreRequestVars().concat(
                VariableScopeSectionKind.Assertions,
                VariableScopeSectionKind.PostResponseVars,
            ),
            fullRequest,
            sourceReference,
        );

        if (refs == undefined) {
            return undefined;
        }

        const { withinSameFile, fromOtherFiles } = refs;

        return {
            staticReferences: {
                fromEnvironmentFiles: [],
                fromGlobalEnvironmentFiles: [],
                fromScriptVariableBlocks: [],
            },
            dynamicReferences: {
                withinSameFile: withinSameFile.filter(({ variableReference }) =>
                    includeReference(variableReference),
                ),
                fromOtherFiles: groupReferencesWithSameRelevance(
                    fromOtherFiles.filter(({ reference }) =>
                        includeReference(reference),
                    ),
                ),
            },
        };
    }

    const matchingStaticEnvVariableDefinitions = [
        BrunoVariableType.Environment,
        BrunoVariableType.Unknown,
    ].includes(variableType)
        ? getMatchingDefinitionsFromEnvFiles(
              collection,
              variableNameForFiltering,
              configuredEnvironment,
          )
        : [];

    // All global environments are treated equally, since there is no setting for the active one.
    const brunoWorkspace = collection.getBrunoWorkspace();
    const matchingGlobalEnvVariableDefinitions =
        brunoWorkspace &&
        [BrunoVariableType.Global, BrunoVariableType.Unknown].includes(
            variableType,
        )
            ? getMatchingDefinitionsFromEnvFiles(
                  brunoWorkspace,
                  variableNameForFiltering,
              )
            : [];

    if (token.isCancellationRequested) {
        addLogEntryForCancellation(logger);
        return undefined;
    }

    const matchingStaticScriptVariableDefinitions = [
        BrunoVariableType.Collection,
        BrunoVariableType.Folder,
        BrunoVariableType.Request,
        BrunoVariableType.Unknown,
    ].includes(variableType)
        ? getMatchingStaticScriptVariableReferences(
              fullRequest,
              variableType as
                  | BrunoVariableType.Collection
                  | BrunoVariableType.Folder
                  | BrunoVariableType.Request
                  | BrunoVariableType.Unknown,
          )
        : [];

    if (token.isCancellationRequested) {
        addLogEntryForCancellation(logger);
        return undefined;
    }

    const dynamicVariableReferencesWithinFile =
        getDynamicVariableReferencesWithinFile(
            fullRequest,
            referenceType,
            variableType,
        );

    if (token.isCancellationRequested) {
        addLogEntryForCancellation(logger);
        return undefined;
    }

    const dynamicVariableReferencesFromOtherFiles =
        getDynamicVariableReferencesFromOtherFiles(
            filePath,
            collection,
            referenceType,
            variableType,
        );

    return {
        staticReferences: {
            fromEnvironmentFiles: matchingStaticEnvVariableDefinitions,
            fromGlobalEnvironmentFiles: matchingGlobalEnvVariableDefinitions,
            fromScriptVariableBlocks: matchingStaticScriptVariableDefinitions,
        },
        dynamicReferences: {
            withinSameFile: dynamicVariableReferencesWithinFile.filter(
                ({ variableReference }) => includeReference(variableReference),
            ),
            fromOtherFiles: dynamicVariableReferencesFromOtherFiles.filter(
                ({ mostRelevantReference: { reference } }) =>
                    includeReference(reference),
            ),
        },
    };
}

function getVariableRefsForPreRequestVarsSection(
    sectionsToCheck: VariableScopeSectionKind[],
    {
        file: { allSections, collection },
        request: { filePath },
    }: VariableSectionRequest,
    sourceReference: {
        referenceType: VariableReferenceType;
    },
):
    | {
          withinSameFile: {
              blockName: string;
              variableReference: BrunoVariableReference;
          }[];
          fromOtherFiles: VariableReferenceFromOtherFile[];
      }
    | undefined {
    const { referenceType } = sourceReference;
    const itemType = collection
        .getStoredDataForPath(filePath)
        ?.item.getItemType();

    if (
        !itemType ||
        // Script blocks and script vars blocks are only valid for certain file types.
        !(
            [
                BrunoFileType.CollectionSettingsFile,
                BrunoFileType.FolderSettingsFile,
                BrunoFileType.RequestFile,
            ] as ItemType[]
        ).includes(itemType)
    ) {
        return undefined;
    }
    const { variableType } = getVariableTypeAndScopeForScriptVars(
        VariableScopeSectionKind.PreRequestVars,
        itemType,
    );

    const relevantSectionsWithinSameFile = allSections.filter(({ kind }) =>
        sectionsToCheck.includes(kind),
    );
    const refsWithinSameFile = relevantSectionsWithinSameFile.flatMap(
        ({ kind, name, variableReferences }) =>
            filterDynamicReferences(
                variableReferences.filter((reference) =>
                    isListedForPreRequestVar(reference, kind),
                ),
                referenceType,
                variableType,
            ).map((ref) => ({ blockName: name, variableReference: ref })),
    );

    if (itemType == BrunoFileType.RequestFile) {
        // Request files cannot have any descendant collection items.
        return {
            withinSameFile: refsWithinSameFile,
            fromOtherFiles: [],
        };
    }

    const ancestorFolderPath = normalizePath(dirname(filePath));
    const descendantItems = collection
        .getAllStoredDataForCollection()
        .filter(({ item }) => {
            const normalizedPath = normalizePath(item.getPath());
            return (
                normalizedPath.startsWith(ancestorFolderPath) &&
                normalizedPath.length > ancestorFolderPath.length
            );
        });

    const relevantRefsForDescendants = descendantItems.flatMap(
        ({ item, additionalData }) => {
            const refsInRelevantSection =
                additionalData?.variableReferences.filter(
                    ({ reference, sectionKind }) =>
                        sectionsToCheck.includes(sectionKind) &&
                        isListedForPreRequestVar(reference, sectionKind),
                );
            return !refsInRelevantSection || refsInRelevantSection.length == 0
                ? []
                : refsInRelevantSection.map(({ reference }) => ({
                      path: item.getPath(),
                      reference,
                  }));
        },
    );

    return {
        withinSameFile: refsWithinSameFile,
        fromOtherFiles: relevantRefsForDescendants.flatMap(
            ({ path, reference }) => {
                const relevantRefs = filterDynamicReferences(
                    [reference],
                    referenceType,
                    variableType,
                );
                return relevantRefs.length == 0
                    ? []
                    : [
                          {
                              path: {
                                  absolute: path,
                                  relativeToSourceFile: relative(
                                      filePath,
                                      path,
                                  ),
                              },
                              indirectionLevel: 1,
                              reference,
                          },
                      ];
            },
        ),
    };
}

/** In non-code sections, only the typed references are from `bru.*` calls. The other ones (e.g. `{{baseUrl}}`) are not listed. */
function isListedForPreRequestVar(
    { variableType }: BrunoVariableReference,
    sectionKind: VariableScopeSectionKind,
) {
    return (
        isCodeSection(sectionKind) || variableType != BrunoVariableType.Unknown
    );
}

function addLogEntryForCancellation(logger?: Logger) {
    logger?.debug(
        `Cancellation requested while searching for variable references.`,
    );
}

function groupReferencesWithSameRelevance(
    references: VariableReferenceFromOtherFile[],
) {
    return references.reduce(
        (prev, curr) => {
            const matchingReferenceIndex = prev.findIndex(
                ({ mostRelevantReference: { reference: registered } }) =>
                    areReferencesEquivalentForLanguageFeatures(
                        curr.reference,
                        registered,
                    ),
            );

            return matchingReferenceIndex < 0
                ? prev.concat({
                      mostRelevantReference: curr,
                      otherMatchingReferences: [],
                  })
                : prev.map((entry, index) =>
                      index != matchingReferenceIndex
                          ? entry
                          : {
                                mostRelevantReference:
                                    entry.mostRelevantReference,
                                otherMatchingReferences:
                                    entry.otherMatchingReferences.concat(curr),
                            },
                  );
        },
        [] as {
            mostRelevantReference: VariableReferenceFromOtherFile;
            otherMatchingReferences: VariableReferenceFromOtherFile[];
        }[],
    );
}
