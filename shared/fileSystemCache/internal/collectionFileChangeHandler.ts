import {
    normalizePath,
    FileChangeType,
    BrunoFileType,
    Collection,
    CollectionFormat,
    CollectionData,
    isCollectionItemWithSequence,
    Logger,
    AdditionalCollectionDataProvider,
    getCollectionRootFilePath,
    getCollectionRootData,
    checkIfPathExistsAsync,
    getItemType,
    NonBrunoSpecificItemType,
} from "../..";
import { basename, dirname } from "path";
import {
    addOrReplaceItemInCollection,
    replaceItemInCollection,
} from "./addOrReplaceItemInCollection";
import { collectionItemProviderLogPrefix } from "./collectionItemProviderLogPrefix";
import { CollectionRegistry } from "./collectionRegistry";
import { isModifiedItemOutdated } from "./isModifiedItemOutdated";
import { LatestReadTracker } from "./latestReadTracker";
import { NotificationBatcher } from "./notificationBatcher";
import { ProcessEnvFileUpdater } from "./processEnvFileUpdater";

export interface CollectionFileChangeHandlerDependencies<T> {
    collectionRegistry: CollectionRegistry<T>;
    additionalDataProvider: AdditionalCollectionDataProvider<T>;
    filePathsToIgnore: RegExp[];
    notificationBatcher: NotificationBatcher<T>;
    onAdditionalContextRootsChanged: (collection: Collection<T>) => void;
    logger?: Logger;
}

/** Applies file system changes to the registered collections and reports the changed items. */
export class CollectionFileChangeHandler<T> {
    constructor(
        private readonly dependencies: CollectionFileChangeHandlerDependencies<T>,
    ) {}

    private processEnvFileUpdater = new ProcessEnvFileUpdater();
    private rootFileReadTracker = new LatestReadTracker();

    /**
     * Reads the root data of a registered collection again, i.e. its root file, its root folder settings and its `.env` file.
     * The root file and the root folder settings are first read before the collection is watched, since they are needed for registering it.
     * So this should be called once the watcher is ready, to not miss changes in between.
     */
    public async reloadRootData(collection: Collection<T>) {
        if (
            !this.dependencies.collectionRegistry
                .getRegisteredCollections()
                .includes(collection)
        ) {
            return;
        }

        const rootDirectory = collection.getRootDirectory();
        const rootFilePath = getCollectionRootFilePath(
            rootDirectory,
            collection.getFormat(),
        );

        if (!(await checkIfPathExistsAsync(rootFilePath))) {
            this.handleCollectionDeletion(rootDirectory);
            return;
        }

        const rootFolderData = collection.getStoredDataForPath(rootDirectory);

        await Promise.all([
            this.processEnvFileUpdater.updateProcessEnvFile(collection),
            this.updateAdditionalContextRoots(collection),
            rootFolderData
                ? this.handleFolderSettingsUpdate(collection, rootFolderData, {
                      onlyNotifyIfOutdated: true,
                  })
                : undefined,
        ]);
    }

    /** Paths that don't belong to a registered collection are ignored. */
    public async handleFileChange(
        path: string,
        fileChangeType: FileChangeType,
    ) {
        const registeredCollection =
            this.dependencies.collectionRegistry.getAncestorCollectionForPath(
                path,
            );

        if (!registeredCollection) {
            return;
        }

        if (
            this.processEnvFileUpdater.isProcessEnvFilePath(
                registeredCollection,
                path,
            )
        ) {
            // The `.env` file is also registered as a regular item below (e.g. for the collection explorer).
            // Its keys are not part of the item, so changes need to be handled separately.
            await this.processEnvFileUpdater.updateProcessEnvFile(
                registeredCollection,
            );
        }

        if (
            (registeredCollection.isRootDirectory(path) ||
                this.doesPathMatchCollectionRootFile(
                    registeredCollection,
                    path,
                )) &&
            fileChangeType == FileChangeType.Deleted &&
            !this.shouldPathBeIgnored(path)
        ) {
            this.dependencies.logger?.info(
                `${collectionItemProviderLogPrefix} Handling deletion of collection '${path}'.`,
            );
            this.handleCollectionDeletion(
                registeredCollection.getRootDirectory(),
            );
            return;
        }

        const maybeRegisteredData =
            registeredCollection.getStoredDataForPath(path);

        if (
            !maybeRegisteredData &&
            fileChangeType == FileChangeType.Created &&
            !this.shouldPathBeIgnored(path)
        ) {
            this.dependencies.logger?.info(
                `${collectionItemProviderLogPrefix} creation of item '${
                    path
                }' in collection '${basename(
                    registeredCollection.getRootDirectory(),
                )}'.`,
            );

            await this.handleItemCreation(registeredCollection, path);
        } else if (
            maybeRegisteredData &&
            fileChangeType == FileChangeType.Deleted &&
            !this.shouldPathBeIgnored(path)
        ) {
            this.dependencies.logger?.info(
                `${collectionItemProviderLogPrefix} deletion of item '${
                    path
                }' in collection '${basename(
                    registeredCollection.getRootDirectory(),
                )}'.`,
            );

            await this.handleItemDeletion(
                registeredCollection,
                maybeRegisteredData,
            );
        } else if (
            maybeRegisteredData &&
            fileChangeType == FileChangeType.Modified &&
            !this.shouldPathBeIgnored(path)
        ) {
            this.dependencies.logger?.info(
                `${collectionItemProviderLogPrefix} modification of item '${
                    path
                }' in collection '${basename(
                    registeredCollection.getRootDirectory(),
                )}'.`,
            );

            await this.handleModificationOfRegisteredItem(
                registeredCollection,
                maybeRegisteredData,
            );
        }
    }

    private handleCollectionDeletion(collectionRootDir: string) {
        const registeredCollection =
            this.dependencies.collectionRegistry.unregisterCollection(
                collectionRootDir,
            );

        if (registeredCollection) {
            this.dependencies.notificationBatcher.add({
                collection: registeredCollection,
                data: registeredCollection.getStoredDataForPath(
                    registeredCollection.getRootDirectory(),
                ) as CollectionData<T>,
                updateType: FileChangeType.Deleted,
            });
        }
    }

    private async handleItemCreation(
        registeredCollection: Collection<T>,
        itemPath: string,
    ) {
        const collectionData = await addOrReplaceItemInCollection({
            collection: registeredCollection,
            fileSystemData: itemPath,
            additionalDataProvider: this.dependencies.additionalDataProvider,
        });
        if (!collectionData) {
            return;
        }

        if (
            collectionData.item.getItemType() ==
                BrunoFileType.FolderSettingsFile ||
            collectionData.item.getItemType() ==
                BrunoFileType.CollectionSettingsFile
        ) {
            // The settings file can be added to an already registered folder without a preceding event for the folder itself.
            const parentFolderData = registeredCollection.getStoredDataForPath(
                dirname(itemPath),
            );

            if (
                parentFolderData &&
                isCollectionItemWithSequence(parentFolderData.item)
            ) {
                await this.handleFolderSettingsUpdate(
                    registeredCollection,
                    parentFolderData,
                );
            }
        }

        this.dependencies.notificationBatcher.add({
            collection: registeredCollection,
            data: collectionData,
            updateType: FileChangeType.Created,
        });
    }

    private async handleItemDeletion(
        registeredCollectionForItem: Collection<T>,
        data: CollectionData<T>,
    ) {
        const { item } = data;
        registeredCollectionForItem.removeTestItemAndDescendants(item);

        if (
            item.isFile() &&
            (item.getItemType() == BrunoFileType.FolderSettingsFile ||
                item.getItemType() == BrunoFileType.CollectionSettingsFile)
        ) {
            const parentFolderData =
                registeredCollectionForItem.getStoredDataForPath(
                    dirname(item.getPath()),
                );

            if (
                parentFolderData &&
                isCollectionItemWithSequence(parentFolderData.item)
            ) {
                await this.handleFolderSettingsUpdate(
                    registeredCollectionForItem,
                    parentFolderData,
                );
            }
        }

        this.dependencies.notificationBatcher.add({
            collection: registeredCollectionForItem,
            data,
            updateType: FileChangeType.Deleted,
        });
    }

    private async handleModificationOfRegisteredItem(
        collectionForItem: Collection<T>,
        collectionData: CollectionData<T>,
    ) {
        const { item: modifiedItem } = collectionData;
        const itemPath = modifiedItem.getPath();

        if (!modifiedItem.isFile()) {
            return;
        }

        if (this.doesPathMatchCollectionRootFile(collectionForItem, itemPath)) {
            await this.updateAdditionalContextRoots(collectionForItem);

            // Changes to the additionalContextRoots are not relevant for the subscribers of the item updates. Therefore, no notifications
            // need to be sent for them.
            // In the yaml format, the collection root file is also the collection settings file, so it still needs to be handled below.
            if (collectionForItem.getFormat() == CollectionFormat.Bru) {
                return;
            }
        }

        if (
            await this.handleChangedItemType(collectionForItem, collectionData)
        ) {
            return;
        }

        if (
            modifiedItem.getItemType() == BrunoFileType.FolderSettingsFile ||
            modifiedItem.getItemType() == BrunoFileType.CollectionSettingsFile
        ) {
            const parentFolderData = collectionForItem.getStoredDataForPath(
                dirname(itemPath),
            );

            if (
                parentFolderData &&
                isCollectionItemWithSequence(parentFolderData.item)
            ) {
                await this.handleFolderSettingsUpdate(
                    collectionForItem,
                    parentFolderData,
                );
            }
        } else if (
            modifiedItem.getItemType() == BrunoFileType.EnvironmentFile ||
            modifiedItem.getItemType() == BrunoFileType.AppFile ||
            (isCollectionItemWithSequence(modifiedItem) &&
                modifiedItem.getItemType() == BrunoFileType.RequestFile)
        ) {
            const newData = await replaceItemInCollection({
                collection: collectionForItem,
                fileSystemData: itemPath,
                additionalDataProvider:
                    this.dependencies.additionalDataProvider,
            });

            if (!newData) {
                return;
            }

            const {
                details: {
                    sequenceOutdated,
                    tagsOutdated,
                    additionalDataOutdated,
                },
            } = isModifiedItemOutdated(
                collectionData,
                newData,
                this.dependencies.additionalDataProvider,
            );

            this.dependencies.notificationBatcher.add({
                collection: collectionForItem,
                data: newData,
                updateType: FileChangeType.Modified,
                changedData:
                    sequenceOutdated || tagsOutdated || additionalDataOutdated
                        ? {
                              sequenceChanged: sequenceOutdated,
                              tagsChanged: tagsOutdated,
                              additionalDataChanged: additionalDataOutdated,
                          }
                        : undefined,
            });
        }
    }

    /** Reads the additional context roots from the collection root file. An unreadable or invalid file keeps the last known ones. */
    private async updateAdditionalContextRoots(collection: Collection<T>) {
        await this.rootFileReadTracker.readLatest(
            getCollectionRootFilePath(
                collection.getRootDirectory(),
                collection.getFormat(),
            ),
            () =>
                getCollectionRootData(
                    collection.getRootDirectory(),
                    collection.getFormat(),
                ),
            (collectionRootData) => {
                if (!collectionRootData) {
                    return;
                }

                const oldRoots = collection.getAdditionalContextRoots();
                const newRoots =
                    collectionRootData.additionalContextRoots ?? [];

                collection.setAdditionalContextRoots(newRoots);

                if (
                    oldRoots.length != newRoots.length ||
                    oldRoots.some((root, index) => root != newRoots[index])
                ) {
                    this.dependencies.onAdditionalContextRootsChanged(
                        collection,
                    );
                }
            },
        );
    }

    /**
     * The type of some files depends on their content (e.g. a file that was invalid or empty can become a valid request file).
     * If the type of such a file changed, the old item is replaced by a new one.
     *
     * @returns `true` if the type has changed and the item was replaced.
     */
    private async handleChangedItemType(
        collection: Collection<T>,
        oldData: CollectionData<T>,
    ) {
        const { item } = oldData;
        const oldType = item.getItemType();

        if (
            oldType != NonBrunoSpecificItemType.OtherFileType &&
            oldType != BrunoFileType.RequestFile &&
            oldType != BrunoFileType.AppFile
        ) {
            return false;
        }

        const newType = await getItemType(collection, item.getPath());

        if (newType === undefined || newType == oldType) {
            return false;
        }

        this.dependencies.logger?.info(
            `${collectionItemProviderLogPrefix} Type of item '${item.getPath()}' changed from '${oldType}' to '${newType}'.`,
        );

        collection.removeTestItemAndDescendants(item);
        this.dependencies.notificationBatcher.add({
            collection,
            data: oldData,
            updateType: FileChangeType.Deleted,
        });
        await this.handleItemCreation(collection, item.getPath());

        return true;
    }

    private async handleFolderSettingsUpdate(
        collection: Collection<T>,
        oldFolderData: CollectionData<T>,
        { onlyNotifyIfOutdated } = { onlyNotifyIfOutdated: false },
    ) {
        const folderPath = oldFolderData.item.getPath();

        // All data from folder settings files currently only affects the respective collection directory item.
        // So only the directory item needs to be updated on changes.
        const newCollectionData = await addOrReplaceItemInCollection({
            collection,
            fileSystemData: folderPath,
            additionalDataProvider: this.dependencies.additionalDataProvider,
        });
        if (!newCollectionData) {
            return;
        }

        const {
            isOutdated,
            details: { sequenceOutdated, tagsOutdated, additionalDataOutdated },
        } = isModifiedItemOutdated(
            oldFolderData,
            newCollectionData,
            this.dependencies.additionalDataProvider,
        );

        if (onlyNotifyIfOutdated && !isOutdated) {
            return;
        }

        this.dependencies.notificationBatcher.add({
            collection,
            data: newCollectionData,
            updateType: FileChangeType.Modified,
            changedData: {
                sequenceChanged: sequenceOutdated,
                tagsChanged: tagsOutdated,
                additionalDataChanged: additionalDataOutdated,
            },
        });
    }

    private shouldPathBeIgnored(path: string) {
        return this.dependencies.filePathsToIgnore.some((patternToIgnore) =>
            path.match(patternToIgnore),
        );
    }

    private doesPathMatchCollectionRootFile(
        collection: Collection<T>,
        path: string,
    ) {
        return (
            normalizePath(path) ==
            normalizePath(
                getCollectionRootFilePath(
                    collection.getRootDirectory(),
                    collection.getFormat(),
                ),
            )
        );
    }
}
