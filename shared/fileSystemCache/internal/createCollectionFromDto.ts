import {
    BrunoAppFile,
    BrunoCollectionSettingsFile,
    BrunoEnvironmentFile,
    BrunoFileType,
    BrunoFolderSettingsFile,
    BrunoRequestFile,
    Collection,
    CollectionData,
    CollectionDirectory,
    CollectionDto,
    CollectionItem,
    CollectionItemDto,
    NonBrunoFile,
    NonBrunoSpecificItemType,
    normalizePath,
} from "../..";

/** The counterpart of the mapping to DTOs in the language server. The items of the client don't have any additional data. */
export function createCollectionFromDto({
    rootDirectory,
    format,
    additionalContextRoots,
    items,
}: CollectionDto) {
    const isRootItem = ({ path }: CollectionItemDto) =>
        normalizePath(path) == normalizePath(rootDirectory);
    const rootItem = items.find(isRootItem);

    const collection = new Collection<undefined>(
        createDirectory(
            rootItem ?? {
                path: rootDirectory,
                itemType: NonBrunoSpecificItemType.Directory,
            },
        ),
        undefined,
        additionalContextRoots,
        format,
    );

    for (const item of items.filter((item) => !isRootItem(item))) {
        collection.addItem(createCollectionDataFromDto(item));
    }

    return collection;
}

export function createCollectionDataFromDto(
    dto: CollectionItemDto,
): CollectionData<undefined> {
    return { item: createItem(dto), additionalData: undefined };
}

function createItem(dto: CollectionItemDto): CollectionItem {
    const { path, itemType, sequence, tags, extendedEnvironmentName } = dto;

    switch (itemType) {
        case NonBrunoSpecificItemType.Directory:
            return createDirectory(dto);
        case NonBrunoSpecificItemType.OtherFileType:
            return new NonBrunoFile(path);
        case BrunoFileType.RequestFile:
            return new BrunoRequestFile(path, sequence, tags);
        case BrunoFileType.AppFile:
            return new BrunoAppFile(path, sequence);
        case BrunoFileType.EnvironmentFile:
            // The variables are only needed by the language server, so they are not part of the DTOs.
            return new BrunoEnvironmentFile(path, [], extendedEnvironmentName);
        case BrunoFileType.FolderSettingsFile:
            return new BrunoFolderSettingsFile(path);
        case BrunoFileType.CollectionSettingsFile:
            return new BrunoCollectionSettingsFile(path);
    }
}

function createDirectory({
    path,
    settingsFilePath,
    sequence,
    tags,
}: CollectionItemDto) {
    return new CollectionDirectory(path, settingsFilePath, sequence, tags);
}
