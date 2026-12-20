import { CollectionFormat } from "../../baseModel/interfaces";

/**
 * Checks only the content of a file that is named like the root file of a collection (see `getCollectionRootFileName`), without looking at the other files of the collection.
 *
 * - `bruno.json` needs to define the type `collection`.
 * - `opencollection.yml` needs to define the top-level key `opencollection`. Request, folder and environment files can be named `opencollection.yml` as well.
 *
 * The rules are stricter than the ones used by `getCollectionRootData` for finding collections in the workspace.
 */
export function isCollectionRootFileContent(
    content: string,
    format: CollectionFormat,
) {
    return format == CollectionFormat.Bru
        ? isBrunoJsonForCollection(content)
        : /^opencollection\s*:/m.test(content);
}

function isBrunoJsonForCollection(content: string) {
    try {
        const parsedContent = JSON.parse(content) as
            { type?: unknown } | null | undefined;

        return parsedContent?.type == "collection";
    } catch {
        return false;
    }
}
