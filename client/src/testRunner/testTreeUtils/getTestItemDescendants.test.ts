import { describe, it, expect } from "@jest/globals";
import {
    createDirectoryItem as dir,
    createRequestFileItem as file,
    createTestTree,
    testTreeRoot as root,
} from "../../_testingUtils";
import { getTestItemDescendants } from "./getTestItemDescendants";

describe("getTestItemDescendants", () => {
    it("returns the descendants of all levels, ordered by depth", () => {
        const { getTestItem } = createTestTree([
            dir("/collection/outer"),
            dir("/collection/outer/inner"),
            file("/collection/outer/inner/a.bru"),
            file("/collection/b.bru"),
        ]);

        expect(
            getTestItemDescendants(getTestItem(root)).map(
                ({ uri }) => uri!.fsPath,
            ),
        ).toEqual([
            "/collection/outer",
            "/collection/b.bru",
            "/collection/outer/inner",
            "/collection/outer/inner/a.bru",
        ]);
    });

    it("returns nothing for an item without children", () => {
        const { getTestItem } = createTestTree([file("/collection/a.bru")]);

        expect(
            getTestItemDescendants(getTestItem("/collection/a.bru")),
        ).toEqual([]);
    });
});
