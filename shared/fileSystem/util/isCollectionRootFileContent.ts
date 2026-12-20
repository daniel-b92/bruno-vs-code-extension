import { CollectionFormat } from "../../baseModel/interfaces";
import { parseBrunoJson } from "../../fileParsing/external/shared/getCollectionRootFileSections";
import { definesCollectionSettings } from "../../fileParsing/external/yamlFormat/getItemTypeOfYamlCollectionFile";

/**
 * Checks only the content of a file that is named like the root file of a collection (see `getCollectionRootFileName`), without looking at the other files of the collection.
 * It is the single place that decides whether such a file defines a collection, so all parts of the extension (e.g. the language server and the TS plugin) agree on the collections.
 *
 * - `bruno.json` needs to define the type `collection`.
 * - `opencollection.yml` needs to define the top-level key `opencollection`. Request, folder and environment files can be named `opencollection.yml` as well.
 */
export function isCollectionRootFileContent(
    content: string,
    format: CollectionFormat,
) {
    return format == CollectionFormat.Bru
        ? parseBrunoJson(content)?.type == "collection"
        : definesCollectionSettings(content);
}
