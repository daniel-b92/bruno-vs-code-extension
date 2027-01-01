import { describe, it, expect } from "@jest/globals";
import { TextDocumentHelper } from "@global_shared";
import { getHoverForTagOccurences } from "./getHoverForTagOccurences";
import { TypedCollection } from "./interfaces";

const docHelper = {
    getMostUsedLineBreak: () => "\n",
} as unknown as TextDocumentHelper;

describe("getHoverForTagOccurences", () => {
    it("escapes a pipe in the collection folder name of a tag usage table", () => {
        const otherCollection = {
            getRootDirectory: () => "/ws/api|v2",
        } as unknown as TypedCollection;

        const result = getHoverForTagOccurences(
            docHelper,
            {
                tag: "smoke",
                pathsInOwnCollection: [],
                inOtherCollections: [
                    {
                        collection: otherCollection,
                        paths: ["/ws/api|v2/request.bru"],
                    },
                ],
            },
        );

        const content = (result?.contents as { value: string }).value;

        expect(content).toContain("| `api\\|v2` | `1` |");
        expect(content).not.toContain("| `api|v2` | `1` |");
    });
});
