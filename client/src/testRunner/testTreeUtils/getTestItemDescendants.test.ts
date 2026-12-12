import { describe, it, expect } from "@jest/globals";
import {
    createDirectoryItem as dir,
    createRequestFileItem as file,
    createTestTree,
    testTreeRoot as root,
    inTestTreeRoot,
} from "../../_testingUtils";
import { getTestItemDescendants } from "./getTestItemDescendants";

describe("getTestItemDescendants", () => {
    it("returns the descendants of all levels, ordered by depth", () => {
        const { getTestItem } = createTestTree([
            dir(inTestTreeRoot("outer")),
            dir(inTestTreeRoot("outer/inner")),
            file(inTestTreeRoot("outer/inner/a.bru")),
            file(inTestTreeRoot("b.bru")),
        ]);

        expect(
            getTestItemDescendants(getTestItem(root)).map(
                ({ uri }) => uri!.fsPath,
            ),
        ).toEqual([
            inTestTreeRoot("outer"),
            inTestTreeRoot("b.bru"),
            inTestTreeRoot("outer/inner"),
            inTestTreeRoot("outer/inner/a.bru"),
        ]);
    });

    it("returns nothing for an item without children", () => {
        const { getTestItem } = createTestTree([file(inTestTreeRoot("a.bru"))]);

        expect(
            getTestItemDescendants(getTestItem(inTestTreeRoot("a.bru"))),
        ).toEqual([]);
    });
});
