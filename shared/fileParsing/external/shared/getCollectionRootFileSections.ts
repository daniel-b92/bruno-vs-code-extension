import { parseCollectionSettingsFile, TextDocumentHelper } from "../../..";

/**
 * Returns the parsed content of a `bruno.json`, if it is valid JSON and an object.
 */
export function parseBrunoJson(
    fileContent: string,
): Record<string, unknown> | undefined {
    try {
        const parsed = JSON.parse(fileContent) as unknown;

        return typeof parsed == "object" && parsed != null
            ? (parsed as Record<string, unknown>)
            : undefined;
    } catch {
        return undefined;
    }
}

/**
 * Returns the object that is stored under the given key in a `bruno.json`, if the file is valid JSON and the value is an object.
 */
export function getBrunoJsonSection(
    fileContent: string,
    key: string,
): Record<string, unknown> | undefined {
    const section = parseBrunoJson(fileContent)?.[key];

    return typeof section == "object" && section != null
        ? (section as Record<string, unknown>)
        : undefined;
}

/**
 * Returns the properties of the `extensions.bruno` section of an `opencollection.yml`.
 */
export function getYamlBrunoExtension(fileContent: string) {
    return parseCollectionSettingsFile(new TextDocumentHelper(fileContent))
        .result?.properties.extensions?.properties.bruno?.properties;
}
