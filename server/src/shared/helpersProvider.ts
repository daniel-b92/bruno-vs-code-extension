import {
    FileChangedEvent,
    CollectionWatcher,
    CollectionItemProvider,
    getPathsToIgnoreForCollections,
    AdditionalCollectionComplexDataProvider,
    AdditionalCollectionDataProviderType,
    BrunoFileType,
    NonBrunoSpecificItemType,
    areVariableReferencesEquivalent,
    areOAuth2TokenConfigsEquivalent,
    areAuthDefinitionsEquivalent,
    CollectionDirectory,
    ConflictingCollectionRootFiles,
} from "@global_shared";
import { Evt } from "evt";
import {
    AdditionalCollectionData,
    getDefaultLogger,
    TypedCollectionItemProvider,
} from ".";

export class HelpersProvider {
    constructor(
        workspaceFolders: string[],
        runInitialCacheLoad: (load: () => Promise<void>) => Promise<void>,
        onConflictingCollectionRootFiles?: (
            conflicts: ConflictingCollectionRootFiles[],
        ) => void,
    ) {
        this.fileChangedEmitter = Evt.create<FileChangedEvent>();
        this.collectionWatcher = new CollectionWatcher(
            this.fileChangedEmitter,
            workspaceFolders,
            getDefaultLogger(),
        );
        this.itemProvider =
            new CollectionItemProvider<AdditionalCollectionData>({
                collectionWatcher: this.collectionWatcher,
                workspaceFolders,
                additionalDataProvider: getAdditionalCollectionDataProvider(),
                filePathsToIgnore: getPathsToIgnoreForCollections(),
                logger: getDefaultLogger(),
                runInitialCacheLoad,
                onConflictingCollectionRootFiles,
            });
    }

    private fileChangedEmitter: Evt<FileChangedEvent>;
    private collectionWatcher: CollectionWatcher;
    private itemProvider: TypedCollectionItemProvider;

    public getItemProvider() {
        return this.itemProvider;
    }

    public dispose() {
        this.itemProvider.dispose();
        this.collectionWatcher.dispose();
    }
}

export function getAdditionalCollectionDataProvider(): AdditionalCollectionComplexDataProvider<AdditionalCollectionData> {
    return {
        paramType:
            AdditionalCollectionDataProviderType.WithAdditionalFullParsing,
        itemTypesRequiringFullFileParsing: [
            BrunoFileType.RequestFile,
            NonBrunoSpecificItemType.Directory,
        ],
        callbacksForItemsRequiringFullParsing: {
            getData(parsedData) {
                return parsedData
                    ? {
                          variableReferences: parsedData.sections.flatMap(
                              ({ kind, name, variableReferences }) =>
                                  variableReferences.map((reference) => ({
                                      reference,
                                      sectionKind: kind,
                                      sectionName: name,
                                  })),
                          ),
                          oAuth2TokenConfigs: parsedData.oAuth2TokenConfigs,
                          auth: parsedData.auth,
                      }
                    : undefined;
            },
            getFilePathForParsing(item) {
                return item.isFile()
                    ? item.getPath()
                    : (item as CollectionDirectory).getSettingsFilePath();
            },
        },
        callbackForOtherItems: () => undefined,
        isAdditionalDataOutdated: (oldData, newData) => {
            return (
                !areVariableReferencesWithSectionsEquivalent(
                    oldData?.variableReferences ?? [],
                    newData?.variableReferences ?? [],
                ) ||
                !areOAuth2TokenConfigsEquivalent(
                    oldData?.oAuth2TokenConfigs ?? [],
                    newData?.oAuth2TokenConfigs ?? [],
                ) ||
                !areAuthDefinitionsEquivalent(oldData?.auth, newData?.auth)
            );
        },
    };
}

type VariableReferenceWithSection =
    NonNullable<AdditionalCollectionData>["variableReferences"][number];

function areVariableReferencesWithSectionsEquivalent(
    references1: VariableReferenceWithSection[],
    references2: VariableReferenceWithSection[],
) {
    return (
        references1.length == references2.length &&
        references1.every((reference1) =>
            references2.some(
                (reference2) =>
                    reference1.sectionKind == reference2.sectionKind &&
                    reference1.sectionName == reference2.sectionName &&
                    areVariableReferencesEquivalent(
                        [reference1.reference],
                        [reference2.reference],
                    ),
            ),
        )
    );
}
