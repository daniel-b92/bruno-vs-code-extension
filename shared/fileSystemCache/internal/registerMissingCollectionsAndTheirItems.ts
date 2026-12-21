import {
    normalizePath,
    getAllCollectionRootDirectories,
    Collection,
    AdditionalCollectionDataProvider,
    getFolderSettingsFilePath,
    CollectionDirectory,
    getAdditionalCollectionData,
    Logger,
    getItemType,
    doesFileNameMatchFolderSettingsFileName,
    CollectionFormat,
    ConflictingCollectionRootFiles,
    isCollectionRootFile,
} from "../..";
import { CollectionRegistry } from "./collectionRegistry";
import { addOrReplaceCollectionData } from "./addOrReplaceItemInCollection";
import { Dirent, readdir } from "fs";
import { promisify } from "util";
import { createCollectionDirectoryInstance } from "./createCollectionDirectoryInstance";
import { getFileSystemDataPath } from "./fileSystemDataUtils";
import { getCollectionItemForFile } from "./getCollectionItem";
import { dirname } from "path";
import { CollectionFileChangeHandler } from "./collectionFileChangeHandler";
import { BrunoWorkspaceFileChangeHandler } from "./brunoWorkspaces/brunoWorkspaceFileChangeHandler";
import { BrunoWorkspaceRegistry } from "./brunoWorkspaces/brunoWorkspaceRegistry";
import { findBrunoWorkspaces } from "./brunoWorkspaces/findBrunoWorkspaces";
import {
    createBrunoWorkspace,
    loadBrunoWorkspaceFiles,
} from "./brunoWorkspaces/loadBrunoWorkspace";
import { assignBrunoWorkspacesToCollections } from "./brunoWorkspaces/assignBrunoWorkspacesToCollections";

export async function registerMissingCollectionsAndTheirItems<T>(
    collectionRegistry: CollectionRegistry<T>,
    brunoWorkspaceRegistry: BrunoWorkspaceRegistry,
    workspaceFolders: string[],
    filePathsToIgnore: RegExp[],
    additionalDataProvider: AdditionalCollectionDataProvider<T>,
    collectionFileChangeHandler: CollectionFileChangeHandler<T>,
    brunoWorkspaceFileChangeHandler: BrunoWorkspaceFileChangeHandler<T>,
    logger?: Logger,
    onConflictingCollectionRootFiles?: (
        conflicts: ConflictingCollectionRootFiles[],
    ) => void,
) {
    const allCollections = await registerAllExistingCollections(
        collectionRegistry,
        workspaceFolders,
        additionalDataProvider,
        collectionFileChangeHandler,
        onConflictingCollectionRootFiles,
    );

    logger?.debug(
        `Found collection root folders: ${JSON.stringify(
            allCollections.map((col) => col.getRootDirectory()),
            null,
            2,
        )}`,
    );

    const toAwait = allCollections.map((collection) =>
        getDescendants(collection.getRootDirectory()).then((descendants) => {
            if (descendants != undefined) {
                return registerItems(
                    collection,
                    filePathsToIgnore,
                    additionalDataProvider,
                    descendants,
                );
            }
        }),
    );

    await Promise.all(toAwait);

    await registerMissingBrunoWorkspaces(
        brunoWorkspaceRegistry,
        workspaceFolders,
        brunoWorkspaceFileChangeHandler,
    );
    assignBrunoWorkspacesToCollections(
        collectionRegistry.getRegisteredCollections(),
        brunoWorkspaceRegistry.getRegisteredBrunoWorkspaces(),
        logger,
    );
}

async function registerMissingBrunoWorkspaces<T>(
    registry: BrunoWorkspaceRegistry,
    workspaceFolders: string[],
    fileChangeHandler: BrunoWorkspaceFileChangeHandler<T>,
) {
    const found = await findBrunoWorkspaces(workspaceFolders);

    for (const foundWorkspace of found) {
        if (!registry.isRegistered(foundWorkspace.rootDirectory)) {
            const workspace = createBrunoWorkspace(foundWorkspace);
            // The files are read afterwards, so changes that happen in between are reported by the watcher.
            await registry.registerBrunoWorkspace(workspace);
            await fileChangeHandler.reloadWorkspaceFile(workspace);
            await loadBrunoWorkspaceFiles(workspace);
        }
    }
}

async function getDescendants(directory: string) {
    return await promisify(readdir)(directory, {
        recursive: true,
        withFileTypes: true,
    }).catch(() => undefined);
}

async function registerItems<T>(
    collection: Collection<T>,
    filePathsToIgnore: RegExp[],
    additionalDataProvider: AdditionalCollectionDataProvider<T>,
    fileSystemEntries: Dirent<string>[],
) {
    const isCollectionRoot = false;
    const format = collection.getFormat();
    const mappedFileSystemEntries = fileSystemEntries.map((entry) => ({
        entry,
        path: getFileSystemDataPath(entry),
    }));
    const allFolderSettingsFiles = mappedFileSystemEntries.filter(
        ({ entry, path }) =>
            entry.isFile() &&
            doesFileNameMatchFolderSettingsFileName(path, format),
    );

    await Promise.all(
        mappedFileSystemEntries
            .filter(({ path }) => {
                return (
                    !collection.getStoredDataForPath(path) &&
                    !shouldPathBeIgnored(filePathsToIgnore, path)
                );
            })
            .map(async ({ entry, path }) => {
                // Skip validation if path exists, since should already have been done earlier.
                // This would also take up extra time, when calling this function multiple times for many items.
                const itemType = await getItemType(collection, entry, false);

                const normalized = normalizePath(path);

                if (!itemType) {
                    return undefined;
                }
                const item = entry.isFile()
                    ? await getCollectionItemForFile(path, itemType, format)
                    : await createCollectionDirectoryInstance(
                          path,
                          format,
                          allFolderSettingsFiles.find(
                              ({ path: p }) =>
                                  normalizePath(dirname(p)) == normalized,
                          )?.path,
                      );

                if (!item) {
                    return undefined;
                }

                const additionalData = await getAdditionalCollectionData(
                    item,
                    additionalDataProvider,
                    isCollectionRoot,
                    isCollectionRootFile(
                        item,
                        collection.getRootDirectory(),
                        format,
                    ),
                    format,
                );

                return addOrReplaceCollectionData<T>({
                    collection,
                    data: { item, additionalData },
                    additionalDataProvider,
                });
            }),
    );
}

async function registerAllExistingCollections<T>(
    registry: CollectionRegistry<T>,
    workspaceFolders: string[],
    additionalDataProvider: AdditionalCollectionDataProvider<T>,
    fileChangeHandler: CollectionFileChangeHandler<T>,
    onConflictingCollectionRootFiles?: (
        conflicts: ConflictingCollectionRootFiles[],
    ) => void,
) {
    const { roots: rootFoldersWithData, conflicts } =
        await getAllCollectionRootDirectories(workspaceFolders);

    if (conflicts.length > 0) {
        onConflictingCollectionRootFiles?.(conflicts);
    }

    return (
        await Promise.all(
            rootFoldersWithData.map(
                async ({ rootFolder, additionalContextRoots, format }) => {
                    const normalizedRootDir = normalizePath(rootFolder);
                    const rootFolderItem =
                        await createCollectionDirectoryInstance(
                            normalizedRootDir,
                            format,
                            await getFolderSettingsFilePath(
                                true,
                                rootFolder,
                                format,
                            ),
                        );

                    const collection = rootFolderItem
                        ? await createCollectionInstance(
                              rootFolderItem,
                              additionalDataProvider,
                              format,
                              additionalContextRoots,
                          )
                        : undefined;

                    if (!collection) {
                        return undefined;
                    }

                    if (
                        !registry
                            .getRegisteredCollections()
                            .some(
                                (registered) =>
                                    normalizePath(
                                        registered.getRootDirectory(),
                                    ) == normalizedRootDir,
                            )
                    ) {
                        // The items are read afterwards, so changes that happen in between are reported by the watcher.
                        await registry.registerCollection(collection);
                        await fileChangeHandler.reloadRootData(collection);
                    }

                    return collection;
                },
            ),
        )
    ).filter((val) => val != undefined);
}

function shouldPathBeIgnored(filePathsToIgnore: RegExp[], path: string) {
    return filePathsToIgnore.some((patternToIgnore) =>
        path.match(patternToIgnore),
    );
}

async function createCollectionInstance<T>(
    rootFolderItem: CollectionDirectory,
    additionalDataProvider: AdditionalCollectionDataProvider<T>,
    format: CollectionFormat,
    additionalContextRoots?: string[],
) {
    const additionalData = await getAdditionalCollectionData(
        rootFolderItem,
        additionalDataProvider,
        true,
        false,
        format,
    );

    return new Collection(
        rootFolderItem,
        additionalData,
        additionalContextRoots ?? [],
        format,
    );
}
