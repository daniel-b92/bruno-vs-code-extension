import { describe, it, expect } from "@jest/globals";
import { Uri } from "vscode";
import {
    createDirectoryItem as dir,
    createRequestFileItem as file,
    createTestTree,
    getTestTreePaths,
    testTreeRoot as root,
    inTestTreeRoot,
} from "../../_testingUtils";
import { removeTestItemFromTree } from "./removeTestItemFromTree";

describe("removeTestItemFromTree", () => {
    it("removes a deleted directory together with its descendants", () => {
        const { controller, collection } = createTestTree([
            dir(inTestTreeRoot("folder")),
            file(inTestTreeRoot("folder/a.bru")),
            file(inTestTreeRoot("b.bru")),
        ]);
        // The cache has already dropped the deleted directory and everything in it
        collection.removeTestItemAndDescendants(dir(inTestTreeRoot("folder")));

        removeTestItemFromTree(
            controller,
            collection,
            Uri.file(inTestTreeRoot("folder")),
        );

        expect(getTestTreePaths(controller)).toEqual([
            root,
            inTestTreeRoot("b.bru"),
        ]);
    });

    it("removes the parent directory when its last test is removed", () => {
        const { controller, collection } = createTestTree([
            dir(inTestTreeRoot("folder")),
            file(inTestTreeRoot("folder/a.bru")),
            file(inTestTreeRoot("b.bru")),
        ]);

        removeTestItemFromTree(
            controller,
            collection,
            Uri.file(inTestTreeRoot("folder/a.bru")),
        );

        expect(getTestTreePaths(controller)).toEqual([
            root,
            inTestTreeRoot("b.bru"),
        ]);
    });

    it("keeps the parent directory if other tests are left in it", () => {
        const { controller, collection } = createTestTree([
            dir(inTestTreeRoot("folder")),
            file(inTestTreeRoot("folder/a.bru")),
            file(inTestTreeRoot("folder/b.bru")),
        ]);

        removeTestItemFromTree(
            controller,
            collection,
            Uri.file(inTestTreeRoot("folder/a.bru")),
        );

        expect(getTestTreePaths(controller)).toEqual([
            root,
            inTestTreeRoot("folder"),
            inTestTreeRoot("folder/b.bru"),
        ]);
    });

    it("removes all ancestors that become empty, but not the collection root", () => {
        const { controller, collection } = createTestTree([
            dir(inTestTreeRoot("outer")),
            dir(inTestTreeRoot("outer/inner")),
            file(inTestTreeRoot("outer/inner/a.bru")),
        ]);

        removeTestItemFromTree(
            controller,
            collection,
            Uri.file(inTestTreeRoot("outer/inner/a.bru")),
        );

        expect(getTestTreePaths(controller)).toEqual([root]);
    });

    it("stops removing ancestors at the first one that still has other children", () => {
        const { controller, collection } = createTestTree([
            dir(inTestTreeRoot("outer")),
            dir(inTestTreeRoot("outer/inner")),
            file(inTestTreeRoot("outer/inner/a.bru")),
            file(inTestTreeRoot("outer/b.bru")),
        ]);

        removeTestItemFromTree(
            controller,
            collection,
            Uri.file(inTestTreeRoot("outer/inner/a.bru")),
        );

        expect(getTestTreePaths(controller)).toEqual([
            root,
            inTestTreeRoot("outer"),
            inTestTreeRoot("outer/b.bru"),
        ]);
    });

    it("removes a deleted collection root from the top level", () => {
        const { controller, collection } = createTestTree([]);

        removeTestItemFromTree(controller, collection, Uri.file(root));

        expect(getTestTreePaths(controller)).toEqual([]);
    });

    it("does nothing for an item that is not part of the tree", () => {
        const { controller, collection } = createTestTree([
            file(inTestTreeRoot("b.bru")),
        ]);

        removeTestItemFromTree(
            controller,
            collection,
            Uri.file(inTestTreeRoot("unknown/c.bru")),
        );

        expect(getTestTreePaths(controller)).toEqual([
            root,
            inTestTreeRoot("b.bru"),
        ]);
    });
});
