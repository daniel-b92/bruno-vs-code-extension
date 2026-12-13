import {
    CollectionFormat,
    getAuthDefinitionFromBruBlocks,
    getAuthDefinitionFromYamlFile,
    getFileContent,
    getOAuth2TokenConfigsFromBruBlocks,
    getOAuth2TokenConfigsFromYamlFile,
    getVariableScopeSectionsFromBlocks,
    getVariableScopeSectionsFromYamlFile,
    ItemType,
    parseBruFile,
    parseYamlDocument,
    ParsedFileDataForComplexProvider,
    TextDocumentHelper,
} from "../../..";

/**
 * Parses the file only once for all the data that is stored in the cache.
 *
 * @param itemType For directories, pass the type of their settings file instead (see `getItemTypeForParsing`).
 */
export function getParsedFileData(
    fileContent: string,
    itemType: ItemType,
    format: CollectionFormat,
): ParsedFileDataForComplexProvider {
    const docHelper = new TextDocumentHelper(fileContent);

    switch (format) {
        case CollectionFormat.Bru: {
            const { blocks } = parseBruFile(docHelper, itemType);

            return {
                sections: getVariableScopeSectionsFromBlocks(blocks),
                oAuth2TokenConfigs: getOAuth2TokenConfigsFromBruBlocks(blocks),
                auth: getAuthDefinitionFromBruBlocks(blocks, itemType),
            };
        }
        case CollectionFormat.Yaml: {
            const parsed = parseYamlDocument(fileContent);

            return {
                sections: getVariableScopeSectionsFromYamlFile(
                    docHelper,
                    itemType,
                    parsed,
                ),
                oAuth2TokenConfigs: getOAuth2TokenConfigsFromYamlFile(
                    docHelper,
                    itemType,
                    parsed,
                ),
                auth: getAuthDefinitionFromYamlFile(
                    docHelper,
                    itemType,
                    parsed,
                ),
            };
        }
    }
}

export async function getParsedFileDataByPath(
    path: string,
    itemType: ItemType,
    format: CollectionFormat,
) {
    const content = await getFileContent(path);

    return content != undefined
        ? getParsedFileData(content, itemType, format)
        : undefined;
}
