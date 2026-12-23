import {
    CollectionFormat,
    getBlockStartPatternByName,
    RequestFileBlockName,
    TopLevelRequestFileProperty,
} from "../../..";

/**
 * Returns the index of the line, in which the general information of a request starts, i.e. the `meta` block (Bru)
 * or the `info` section (Yaml). Only searches for that line, so that it also works while the rest of the file is edited.
 */
export function getRequestInfoLineIndex(
    content: string,
    format: CollectionFormat,
) {
    const name =
        format == CollectionFormat.Yaml
            ? TopLevelRequestFileProperty.Info
            : RequestFileBlockName.Meta;
    const match = content.match(
        format == CollectionFormat.Yaml
            ? // Only the top level key is not indented.
              new RegExp(`^${name}[ \\t]*:`, "m")
            : getBlockStartPatternByName(name),
    );

    if (!match) {
        return undefined;
    }

    // The match of the Bru pattern can include preceding empty lines.
    const startOfName = (match.index as number) + match[0].indexOf(name);

    return content.substring(0, startOfName).split("\n").length - 1;
}
