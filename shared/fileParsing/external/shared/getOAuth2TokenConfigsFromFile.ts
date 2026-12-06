import {
    CollectionFormat,
    getOAuth2TokenConfigsFromBruBlocks,
    getOAuth2TokenConfigsFromYamlFile,
    ItemType,
    OAuth2TokenConfig,
    parseBruFile,
    TextDocumentHelper,
} from "../../..";

/**
 * @param itemType For directories, pass the type of their settings file instead (see `getItemTypeForParsing`).
 */
export function getOAuth2TokenConfigsFromFile(
    fileContent: string,
    itemType: ItemType,
    format: CollectionFormat,
): OAuth2TokenConfig[] {
    const docHelper = new TextDocumentHelper(fileContent);

    switch (format) {
        case CollectionFormat.Bru:
            return getOAuth2TokenConfigsFromBruBlocks(
                parseBruFile(docHelper, itemType).blocks,
            );
        case CollectionFormat.Yaml:
            return getOAuth2TokenConfigsFromYamlFile(docHelper, itemType);
    }
}
