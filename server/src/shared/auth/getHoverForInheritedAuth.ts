import { AuthDefinition, Range } from "@global_shared";
import { relative } from "path";
import { pathToFileURL } from "url";
import { Hover, MarkupKind } from "vscode-languageserver";
import { TypedCollection } from "../interfaces";
import { wrapInCodeSpan } from "../markdown/wrapInCodeSpan";
import { resolveInheritedAuth } from "./resolveInheritedAuth";

/** Shows which auth Bruno uses for an inherited auth and where it is defined. */
export function getHoverForInheritedAuth(
    collection: TypedCollection,
    /** For a request: its own folder. For a folder settings file: the parent of its folder. */
    firstFolderPath: string,
    /** The range of the `inherit` value. */
    range: Range,
): Hover {
    const resolved = resolveInheritedAuth(collection, firstFolderPath);
    const source =
        resolved.sourcePath === undefined
            ? "the collection"
            : getLinkToSource(
                  collection,
                  resolved.sourcePath,
                  resolved.kind == "defined"
                      ? resolved.definition.range
                      : resolved.range,
              );

    return {
        contents: {
            kind: MarkupKind.Markdown,
            value:
                resolved.kind == "defined"
                    ? getMarkdownForDefinition(source, resolved.definition)
                    : `Inherited from ${source}: no auth`,
        },
        range,
    };
}

function getLinkToSource(
    collection: TypedCollection,
    sourcePath: string,
    modeRange: Range | undefined,
) {
    const line = modeRange ? `#L${modeRange.start.line + 1}` : "";

    return `[${wrapInCodeSpan(relative(collection.getRootDirectory(), sourcePath))}](${pathToFileURL(sourcePath).href}${line})`;
}

function getMarkdownForDefinition(
    source: string,
    { mode, fields }: AuthDefinition,
) {
    return [
        `Inherited from ${source}`,
        `Mode: ${wrapInCodeSpan(mode)}`,
        ...(fields.length > 0 ? [getCodeBlock(fields)] : []),
    ].join("\n\n");
}

/** A code block shows the values as they are written, without any Markdown escaping. */
function getCodeBlock(fields: AuthDefinition["fields"]) {
    const content = fields
        .map(({ key, value }) => `${key}: ${value}`)
        .join("\n");
    // The fence needs to be longer than any sequence of backticks in the content.
    const fence = "`".repeat(
        Math.max(
            3,
            ...(content.match(/`+/g) ?? []).map((run) => run.length + 1),
        ),
    );

    return `${fence}\n${content}\n${fence}`;
}
