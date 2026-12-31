import {
    AdditionalCollectionDataProvider,
    isCollectionDirectory,
    CollectionItemWithTags,
    CollectionData,
    isCollectionItemWithSequence,
    isCollectionItemWithTags,
    normalizePath,
} from "../..";

export interface OutdatedPropertyDetails {
    sequenceOutdated: boolean;
    additionalDataOutdated: boolean;
    tagsOutdated: boolean;
}

export function isModifiedItemOutdated<T>(
    alreadyRegisteredData: CollectionData<T>,
    newData: CollectionData<T>,
    additionalDataProvider: AdditionalCollectionDataProvider<T>,
): { isOutdated: boolean; details: OutdatedPropertyDetails } {
    const { item: oldItem } = alreadyRegisteredData;
    const { item: newItem } = newData;

    const isSequenceOutdated =
        isCollectionItemWithSequence(newItem) &&
        isCollectionItemWithSequence(oldItem) &&
        oldItem.getSequence() != newItem.getSequence();

    const areTagsOutdated =
        isCollectionItemWithTags(oldItem) &&
        isCollectionItemWithTags(newItem) &&
        !areTagsUpToDate(oldItem, newItem);

    // The settings file path is stored in the item itself, so the item needs to be replaced if it changes (e.g. if the settings file was added or deleted).
    // The additional data of the item is replaced together with it, so this is reported as outdated additional data.
    const isOutdatedDueToAdditionaData =
        additionalDataProvider.isAdditionalDataOutdated(
            alreadyRegisteredData.additionalData,
            newData.additionalData,
        ) ||
        (isCollectionDirectory(oldItem) &&
            isCollectionDirectory(newItem) &&
            normalizeSettingsFilePath(oldItem.getSettingsFilePath()) !=
                normalizeSettingsFilePath(newItem.getSettingsFilePath()));

    return {
        isOutdated:
            isSequenceOutdated ||
            areTagsOutdated ||
            isOutdatedDueToAdditionaData,
        details: {
            sequenceOutdated: isSequenceOutdated,
            tagsOutdated: areTagsOutdated,
            additionalDataOutdated: isOutdatedDueToAdditionaData,
        },
    };
}

function normalizeSettingsFilePath(path: string | undefined) {
    return path === undefined ? undefined : normalizePath(path, false);
}

function areTagsUpToDate(
    alreadyRegisteredItem: CollectionItemWithTags,
    newItem: CollectionItemWithTags,
) {
    const newItemTags = newItem.getTags();
    const oldItemTags = alreadyRegisteredItem.getTags();

    if (newItemTags === undefined || oldItemTags === undefined) {
        return newItemTags === undefined && oldItemTags === undefined;
    }

    if (newItemTags.length !== oldItemTags.length) {
        return false;
    }

    const oldTagCounts = new Map<string, number>();
    for (const tag of oldItemTags) {
        oldTagCounts.set(tag, (oldTagCounts.get(tag) ?? 0) + 1);
    }

    for (const tag of newItemTags) {
        const remaining = oldTagCounts.get(tag);
        if (!remaining) {
            return false;
        }
        oldTagCounts.set(tag, remaining - 1);
    }

        // The order of the tags matters as well, because it is shown in
      //  collection explorer and the test explorer.
    return oldItemTags.every((tag, index) => tag == newItemTags[index]);
}
