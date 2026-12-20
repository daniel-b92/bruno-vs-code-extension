import { Document, parseDocument } from "yaml";
import {
    BrunoFileType,
    CollectionFormat,
    doesFileNameMatchFolderSettingsFileName,
    TopLevelCollectionSettingsProperty,
} from "../../..";

/**
 * Checks whether a Yaml file defines the top-level key `opencollection`, which only the collection settings file (and therefore the root file of a collection) does.
 * Request, folder and environment files can be named `opencollection.yml` as well, but don't define it.
 */
export function definesCollectionSettings(
    text: string,
    /** If defined, it is used instead of parsing the text again. It needs to be the parsed text. */
    parsedDocument?: Document,
) {
    return (parsedDocument ?? parseDocument(text)).has(
        TopLevelCollectionSettingsProperty.OpenCollection,
    );
}

/**
 * Determines the type of a Yaml file in a collection only from its name and its content, so no information about the collection is needed.
 * It is meant for files that are known to be part of a Yaml collection and to define scripts.
 *
 * - Folder settings files are always named `folder.yml`.
 * - The collection settings file is the only file that defines the top-level key `opencollection`.
 * - All other files are treated like request files. (Their content decides whether they contain any scripts.)
 */
export function getItemTypeOfYamlCollectionFile(
    path: string,
    text: string,
    /** If defined, it is used instead of parsing the text again. It needs to be the parsed text. */
    parsedDocument?: Document,
):
    | BrunoFileType.RequestFile
    | BrunoFileType.FolderSettingsFile
    | BrunoFileType.CollectionSettingsFile {
    if (doesFileNameMatchFolderSettingsFileName(path, CollectionFormat.Yaml)) {
        return BrunoFileType.FolderSettingsFile;
    }

    return definesCollectionSettings(text, parsedDocument)
        ? BrunoFileType.CollectionSettingsFile
        : BrunoFileType.RequestFile;
}
