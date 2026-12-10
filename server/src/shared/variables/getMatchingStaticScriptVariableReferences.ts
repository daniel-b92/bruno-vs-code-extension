import {
    BrunoFileType,
    BrunoVariableReference,
    BrunoVariableType,
    isCollectionDirectory,
    isPathEqualOrDescendant,
    normalizePath,
    VariableAvailabilityScope,
    VariableAvailabilityScopes,
    VariableReferenceType,
} from "@global_shared";
import {
    VariableSectionRequest,
    EquivalentVariableReferencesFromOtherFiles,
    StaticScriptVariableReference,
} from "./interfaces";
import { dirname, relative } from "path";
import { areReferencesEquivalentForLanguageFeatures } from "./areReferencesEquivalentForLanguageFeatures";
import { isDynamicVariableReference } from "./isDynamicVariableReference";

export function getMatchingStaticScriptVariableReferences(
    {
        file: { allSections, collection },
        request: { filePath },
    }: {
        file: Pick<
            VariableSectionRequest["file"],
            "allSections" | "collection"
        >;
        request: Pick<VariableSectionRequest["request"], "filePath">;
    },
    /** For `Unknown` (reads by name, e.g. `{{name}}`), the request, folder and collection variables are all relevant. */
    variableType:
        | BrunoVariableType.Collection
        | BrunoVariableType.Folder
        | BrunoVariableType.Request
        | BrunoVariableType.Unknown,
): EquivalentVariableReferencesFromOtherFiles<StaticScriptVariableReference>[] {
    const relevantTypes =
        variableType == BrunoVariableType.Unknown
            ? [
                  BrunoVariableType.Request,
                  BrunoVariableType.Folder,
                  BrunoVariableType.Collection,
              ]
            : [variableType];
    // Bruno provides the request, folder and collection variables (which can only be defined in pre-request vars) to all script runtimes, so the section kind does not matter.
    const relevantScope =
        VariableAvailabilityScopes.PreRequestScriptForOwnItemAndDescendants;
    // Avoid using cached data for determining references within own file because unsaved changes would be ignored.
    const allReferencesFromSameFile = allSections.flatMap(
        ({ name: sectionName, variableReferences }) =>
            (variableReferences ?? []).map((reference) => ({
                reference,
                sectionName,
            })),
    );

    const relevantReferencesFromSameFile = {
        path: { absolute: filePath, relativeToSourceFile: "." },
        indirectionLevel: 0,
        definingFile: ".",
        references: getRelevantReferences(
            allReferencesFromSameFile,
            relevantTypes,
            relevantScope,
        ),
    };

    const relevantReferencesFromOtherFiles = collection
        .getCommonAncestorData(filePath)
        .filter(
            ({ item, additionalData }) =>
                additionalData != undefined && !isItemOfOwnFile(item, filePath),
        )
        .map(({ item, additionalData }) => ({
            path: {
                absolute: item.getPath(),
                relativeToSourceFile: relative(filePath, item.getPath()),
            },
            definingFile: getRelativePathOfDefiningFile(item, filePath),
            references: getRelevantReferences(
                additionalData?.variableReferences.map(
                    ({ reference, sectionName }) => ({
                        reference,
                        sectionName,
                    }),
                ) ?? [],
                relevantTypes,
                relevantScope,
            ),
        }))
        // Sort paths descending by length
        .sort(
            ({ path: { absolute: path1 } }, { path: { absolute: path2 } }) =>
                path2.length - path1.length,
        )
        // indirection level starts with 1 because only references from ancestor items are counted here.
        .map((data, index) => ({ ...data, indirectionLevel: index + 1 }));

    return groupReferences(
        relevantReferencesFromOtherFiles.concat(relevantReferencesFromSameFile),
    );
}

/**
 * The values in folder and collection settings files are resolved for each request in the folder, the ones in environment files for each request in the collection.
 * So the folder and request variables that apply to these requests override the definitions that are available in the file itself.
 *
 * @returns The definitions of the variable below the folder of the given settings file or in the whole collection for environment files (empty for other files).
 */
export function getStaticScriptVariableDefinitionsInDescendants(
    {
        file: { collection },
        request: { filePath },
    }: {
        file: Pick<VariableSectionRequest["file"], "collection">;
        request: Pick<VariableSectionRequest["request"], "filePath">;
    },
    variableName: string,
): Pick<StaticScriptVariableReference, "reference" | "definingFile">[] {
    const itemType = collection
        .getStoredDataForPath(filePath)
        ?.item.getItemType();

    const isEnvironmentFile = itemType == BrunoFileType.EnvironmentFile;

    if (
        !isEnvironmentFile &&
        itemType != BrunoFileType.CollectionSettingsFile &&
        itemType != BrunoFileType.FolderSettingsFile
    ) {
        return [];
    }

    const folderPath = isEnvironmentFile
        ? collection.getRootDirectory()
        : dirname(filePath);

    return collection
        .getAllStoredDataForCollection()
        .filter(
            ({ item }) =>
                isPathEqualOrDescendant(item.getPath(), folderPath) &&
                // The directory of the settings file contains the definitions of the settings file itself.
                normalizePath(item.getPath()) != normalizePath(folderPath) &&
                !isItemOfOwnFile(item, filePath),
        )
        .flatMap(({ item, additionalData }) =>
            getRelevantReferences(
                additionalData?.variableReferences ?? [],
                [BrunoVariableType.Request, BrunoVariableType.Folder],
                VariableAvailabilityScopes.PreRequestScriptForOwnItemAndDescendants,
            )
                .filter(
                    ({ reference }) => reference.variableName == variableName,
                )
                .map(({ reference }) => ({
                    reference,
                    definingFile: getRelativePathOfDefiningFile(item, filePath),
                })),
        );
}

/**
 * The data of a folder or collection settings file is stored in the directory,
 * so a directory also belongs to the own file if its settings file is the own file.
 */
function isItemOfOwnFile(
    item: Parameters<typeof isCollectionDirectory>[0],
    filePath: string,
) {
    const ownPath = normalizePath(filePath);
    const settingsFilePath = isCollectionDirectory(item)
        ? item.getSettingsFilePath()
        : undefined;

    return (
        normalizePath(item.getPath()) == ownPath ||
        (settingsFilePath != undefined &&
            normalizePath(settingsFilePath) == ownPath)
    );
}

/** The path is relative to the directory of the source file. */
function getRelativePathOfDefiningFile(
    item: Parameters<typeof isCollectionDirectory>[0],
    sourceFilePath: string,
) {
    const definingFilePath =
        (isCollectionDirectory(item)
            ? item.getSettingsFilePath()
            : undefined) ?? item.getPath();

    return relative(dirname(sourceFilePath), definingFilePath);
}

function getRelevantReferences(
    refs: ReferenceWithSectionName[],
    variableTypes: BrunoVariableType[],
    relevantScope: VariableAvailabilityScope,
) {
    return refs.filter(
        ({ reference: { referenceType, scope, variableType: v } }) =>
            !isDynamicVariableReference(scope) &&
            referenceType == VariableReferenceType.Write &&
            scope == relevantScope &&
            variableTypes.includes(v),
    );
}

function groupReferences(
    allReferences: {
        path: { absolute: string; relativeToSourceFile: string };
        references: ReferenceWithSectionName[];
        indirectionLevel: number;
        definingFile: string;
    }[],
) {
    return allReferences
        .flatMap(({ path, indirectionLevel, definingFile, references }) =>
            references.map(({ reference, sectionName }) => ({
                path,
                definingFile,
                indirectionLevel,
                reference,
                sectionName,
            })),
        )
        .reduce((prev, curr) => {
            const matchingReferenceIndex = prev.findIndex(
                ({ mostRelevantReference: { reference: registered } }) =>
                    areReferencesEquivalentForLanguageFeatures(
                        curr.reference,
                        registered,
                    ),
            );

            if (matchingReferenceIndex < 0) {
                return prev.concat({
                    mostRelevantReference: curr,
                    otherMatchingReferences: [],
                });
            }

            const mostRelevantSoFar =
                prev[matchingReferenceIndex].mostRelevantReference;

            if (curr.indirectionLevel < mostRelevantSoFar.indirectionLevel) {
                return prev.map((entry, index) =>
                    index != matchingReferenceIndex
                        ? entry
                        : {
                              mostRelevantReference: curr,
                              otherMatchingReferences:
                                  entry.otherMatchingReferences.concat(
                                      mostRelevantSoFar,
                                  ),
                          },
                );
            }

            return prev.map((entry, index) =>
                index != matchingReferenceIndex
                    ? entry
                    : {
                          mostRelevantReference: entry.mostRelevantReference,
                          otherMatchingReferences:
                              entry.otherMatchingReferences.concat(curr),
                      },
            );
        }, [] as EquivalentVariableReferencesFromOtherFiles<StaticScriptVariableReference>[]);
}

interface ReferenceWithSectionName {
    reference: BrunoVariableReference;
    sectionName: string;
}
