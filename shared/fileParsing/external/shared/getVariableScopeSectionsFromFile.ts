import {
    CollectionFormat,
    getFileContent,
    getVariableScopeSectionsFromBlocks,
    getVariableScopeSectionsFromYamlFile,
    ItemType,
    parseBruFile,
    TextDocumentHelper,
    VariableScopeSection,
} from "../../..";

/**
 * @param itemType For directories, pass the type of their settings file instead (`FolderSettingsFile` or `CollectionSettingsFile` for the collection root), e.g. via `getItemTypeForParsing`.
 * It determines whether the variables defined in the pre-request vars are folder or collection variables.
 * The Yaml format additionally needs it for determining the structure of the file.
 */
export function getVariableScopeSectionsFromFile(
    fileContent: string,
    itemType: ItemType,
    format: CollectionFormat,
): VariableScopeSection[] {
    const docHelper = new TextDocumentHelper(fileContent);

    switch (format) {
        case CollectionFormat.Bru:
            return getVariableScopeSectionsFromBlocks(
                parseBruFile(docHelper, itemType).blocks,
            );
        case CollectionFormat.Yaml:
            return getVariableScopeSectionsFromYamlFile(docHelper, itemType);
    }
}

export async function getVariableScopeSectionsFromFileByPath(
    path: string,
    itemType: ItemType,
    format: CollectionFormat,
) {
    const content = await getFileContent(path);

    return content
        ? getVariableScopeSectionsFromFile(content, itemType, format)
        : undefined;
}
