import { TagOccurences, TextDocumentHelper } from "@global_shared";
import { basename } from "path";
import { Hover } from "vscode-languageserver";
import { AdditionalCollectionData } from "./interfaces";
import { wrapInCodeSpanForTableCell } from "./markdown/wrapInCodeSpanForTableCell";

export function getHoverForTagOccurences(
    docHelper: TextDocumentHelper,
    {
        pathsInOwnCollection,
        inOtherCollections,
    }: TagOccurences<AdditionalCollectionData>,
): Hover | undefined {
    const lineBreak = docHelper.getMostUsedLineBreak();
    const tableHeader = `| collection | usages |
| :--------------- | ----------------: | ${lineBreak}`;

    if (pathsInOwnCollection.length == 0 && inOtherCollections.length == 0) {
        return { contents: "No other usages found." };
    }

    const content = tableHeader
        .concat(
            pathsInOwnCollection.length > 0
                ? `| ${wrapInCodeSpanForTableCell("own")} | ${wrapInCodeSpanForTableCell(`${pathsInOwnCollection.length} other file(s)`)} | ${lineBreak}`
                : "",
        )
        .concat(
            inOtherCollections.length > 0
                ? inOtherCollections
                      .map(
                          ({ collection, paths }) =>
                              `| ${wrapInCodeSpanForTableCell(basename(collection.getRootDirectory()))} | ${wrapInCodeSpanForTableCell(String(paths.length))} |`,
                      )
                      .join(lineBreak)
                : "",
        );

    return { contents: { kind: "markdown", value: content } };
}
