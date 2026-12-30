import { RequestFileBlockName } from "../../../../..";

/**
 * Bruno writes dictionary keys in double quotes if they contain a colon, a space, a double quote or a brace
 * (e.g. `"filter:name": x` in a `params:query` block).
 * So far, only the `params:query` block supports such quoted keys in this extension.
 */
export function doesDictionaryBlockSupportQuotedKeys(
    dictionaryBlockName: string,
) {
    return dictionaryBlockName == RequestFileBlockName.QueryParams;
}
