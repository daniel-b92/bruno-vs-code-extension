import {
    CollectionDto,
    CollectionItem,
    CollectionItemDto,
    isCollectionDirectory,
    isCollectionItemWithSequence,
    isCollectionItemWithTags,
    isEnvironmentFile,
} from "@global_shared";
import { TypedCollection } from "./interfaces";

/** The additional data of the items is only needed by the server, so it is not part of the DTOs. */
export function mapToCollectionDto(collection: TypedCollection): CollectionDto {
    return {
        rootDirectory: collection.getRootDirectory(),
        format: collection.getFormat(),
        additionalContextRoots: collection.getAdditionalContextRoots(),
        items: collection
            .getAllStoredDataForCollection()
            .map(({ item }) => mapToCollectionItemDto(item)),
    };
}

export function mapToCollectionItemDto(
    item: CollectionItem,
): CollectionItemDto {
    return {
        path: item.getPath(),
        itemType: item.getItemType(),
        sequence: isCollectionItemWithSequence(item)
            ? item.getSequence()
            : undefined,
        tags: isCollectionItemWithTags(item) ? item.getTags() : undefined,
        settingsFilePath: isCollectionDirectory(item)
            ? item.getSettingsFilePath()
            : undefined,
        extendedEnvironmentName: isEnvironmentFile(item)
            ? item.getExtends()
            : undefined,
    };
}
