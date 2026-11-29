import { describe, it, expect } from "@jest/globals";
import {
    createDirectoryItem as dir,
    createFakeUri as uriOf,
    createRequestFileItem as file,
    createTestTree,
    getTestTreePaths,
    testTreeRoot as root,
} from "../../_testingUtils";
import { removeTestItemFromTree } from "./removeTestItemFromTree";

describe("removeTestItemFromTree", () => {
    it("removes a deleted directory together with its descendants", () => {
        const { controller, collection } = createTestTree([
            dir("/collection/folder"),
            file("/collection/folder/a.bru"),
            file("/collection/b.bru"),
        ]);
        // The cache has already dropped the deleted directory and everything in it
        collection.removeTestItemAndDescendants(dir("/collection/folder"));

        removeTestItemFromTree(
            controller,
            collection,
            uriOf("/collection/folder"),
        );

        expect(getTestTreePaths(controller)).toEqual([
            root,
            "/collection/b.bru",
        ]);
    });

    it("removes the parent directory when its last test is removed", () => {
        const { controller, collection } = createTestTree([
            dir("/collection/folder"),
            file("/collection/folder/a.bru"),
            file("/collection/b.bru"),
        ]);

        removeTestItemFromTree(
            controller,
            collection,
            uriOf("/collection/folder/a.bru"),
        );

        expect(getTestTreePaths(controller)).toEqual([
            root,
            "/collection/b.bru",
        ]);
    });

    it("keeps the parent directory if other tests are left in it", () => {
        const { controller, collection } = createTestTree([
            dir("/collection/folder"),
            file("/collection/folder/a.bru"),
            file("/collection/folder/b.bru"),
        ]);

        removeTestItemFromTree(
            controller,
            collection,
            uriOf("/collection/folder/a.bru"),
        );

        expect(getTestTreePaths(controller)).toEqual([
            root,
            "/collection/folder",
            "/collection/folder/b.bru",
        ]);
    });

    it("removes all ancestors that become empty, but not the collection root", () => {
        const { controller, collection } = createTestTree([
            dir("/collection/outer"),
            dir("/collection/outer/inner"),
            file("/collection/outer/inner/a.bru"),
        ]);

        removeTestItemFromTree(
            controller,
            collection,
            uriOf("/collection/outer/inner/a.bru"),
        );

        expect(getTestTreePaths(controller)).toEqual([root]);
    });

    it("stops removing ancestors at the first one that still has other children", () => {
        const { controller, collection } = createTestTree([
            dir("/collection/outer"),
            dir("/collection/outer/inner"),
            file("/collection/outer/inner/a.bru"),
            file("/collection/outer/b.bru"),
        ]);

        removeTestItemFromTree(
            controller,
            collection,
            uriOf("/collection/outer/inner/a.bru"),
        );

        expect(getTestTreePaths(controller)).toEqual([
            root,
            "/collection/outer",
            "/collection/outer/b.bru",
        ]);
    });

    it("removes a deleted collection root from the top level", () => {
        const { controller, collection } = createTestTree([]);

        removeTestItemFromTree(controller, collection, uriOf(root));

        expect(getTestTreePaths(controller)).toEqual([]);
    });

    it("does nothing for an item that is not part of the tree", () => {
        const { controller, collection } = createTestTree([
            file("/collection/b.bru"),
        ]);

        removeTestItemFromTree(
            controller,
            collection,
            uriOf("/collection/unknown/c.bru"),
        );

        expect(getTestTreePaths(controller)).toEqual([
            root,
            "/collection/b.bru",
        ]);
    });
});
