import {
    AdditionalCollectionComplexDataProvider,
    AdditionalCollectionDataProviderType,
    AdditionalCollectionSimpleDataProvider,
    CollectionFormat,
    CollectionItem,
    BrunoFileType,
    getVariableScopeSectionsFromFileByPath,
    ItemType,
    NonBrunoSpecificItemType,
} from "../..";

export async function getAdditionalCollectionData<T>(
    item: CollectionItem,
    additionalDataProvider:
        | AdditionalCollectionSimpleDataProvider<T>
        | AdditionalCollectionComplexDataProvider<T>,
    isCollectionRoot: boolean,
    isCollectionRootFile: boolean,
    format: CollectionFormat,
) {
    switch (additionalDataProvider.paramType) {
        case AdditionalCollectionDataProviderType.SimpleCollectionItem:
            return additionalDataProvider.callback(
                item,
                isCollectionRoot,
                isCollectionRootFile,
            );
        case AdditionalCollectionDataProviderType.WithAdditionalFullParsing:
            const {
                callbacksForItemsRequiringFullParsing: {
                    getData,
                    getFilePathForParsing,
                },
                callbackForOtherItems,
                itemTypesRequiringFullFileParsing,
            } = additionalDataProvider;

            if (
                !itemTypesRequiringFullFileParsing.includes(item.getItemType())
            ) {
                return callbackForOtherItems(item);
            }

            const toParse = getFilePathForParsing(item);
            const sections = toParse
                ? await getVariableScopeSectionsFromFileByPath(
                      toParse,
                      getItemTypeForParsing(
                          item.getItemType(),
                          isCollectionRoot,
                      ),
                      format,
                  )
                : undefined;

            return getData(sections ? { sections } : undefined);
    }
}

/**
 * Directories are parsed as their settings file. The exact type of settings file is needed,
 * e.g. for determining whether the variables defined in it are folder or collection variables.
 */
export function getItemTypeForParsing(
    itemType: ItemType,
    isCollectionRoot: boolean,
) {
    return itemType == NonBrunoSpecificItemType.Directory
        ? isCollectionRoot
            ? BrunoFileType.CollectionSettingsFile
            : BrunoFileType.FolderSettingsFile
        : itemType;
}
