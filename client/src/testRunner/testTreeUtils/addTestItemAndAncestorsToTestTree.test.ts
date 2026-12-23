import { describe, it, expect, jest, afterEach } from "@jest/globals";
import { CollectionFormat } from "@global_shared";
import {
    createCollectionForTestTree,
    createDirectoryItem as dir,
    createRequestFileItem as file,
    getTestTreePaths,
    testTreeRoot as root,
    inTestTreeRoot,
} from "../../_testingUtils";
import { addTestItemAndAncestorsToTestTree } from "./addTestItemAndAncestorsToTestTree";

describe("addTestItemAndAncestorsToTestTree", () => {
    afterEach(() => {
        jest.restoreAllMocks();
    });

    it("adds an item below the collection root", () => {
        const a = file(inTestTreeRoot("a.bru"));
        const { controller, collection } = createCollectionForTestTree(
            [a],
            CollectionFormat.Bru,
        );

        addTestItemAndAncestorsToTestTree(controller, collection, a);

        expect(getTestTreePaths(controller)).toEqual([
            root,
            inTestTreeRoot("a.bru"),
        ]);
    });

    it("adds all missing ancestor directories", () => {
        const a = file(inTestTreeRoot("outer/inner/a.bru"));
        const { controller, collection } = createCollectionForTestTree(
            [
                dir(inTestTreeRoot("outer")),
                dir(inTestTreeRoot("outer/inner")),
                a,
            ],
            CollectionFormat.Bru,
        );

        addTestItemAndAncestorsToTestTree(controller, collection, a);

        expect(getTestTreePaths(controller)).toEqual([
            root,
            inTestTreeRoot("outer"),
            inTestTreeRoot("outer/inner"),
            inTestTreeRoot("outer/inner/a.bru"),
        ]);
    });

    it("keeps the items that are already part of the tree", () => {
        const a = file(inTestTreeRoot("folder/a.bru"));
        const b = file(inTestTreeRoot("folder/b.bru"));
        const { controller, collection } = createCollectionForTestTree(
            [dir(inTestTreeRoot("folder")), a, b],
            CollectionFormat.Bru,
        );

        addTestItemAndAncestorsToTestTree(controller, collection, a);
        addTestItemAndAncestorsToTestTree(controller, collection, b);

        expect(getTestTreePaths(controller)).toEqual([
            root,
            inTestTreeRoot("folder"),
            inTestTreeRoot("folder/a.bru"),
            inTestTreeRoot("folder/b.bru"),
        ]);
    });

    it.each([inTestTreeRoot("users/get.bru"), inTestTreeRoot("user.bru")])(
        "does not add a directory, whose name is only a prefix of the path '%s'",
        (path) => {
            const item = file(path);
            const { controller, collection } = createCollectionForTestTree(
                [
                    dir(inTestTreeRoot("user")),
                    dir(inTestTreeRoot("users")),
                    item,
                ],
                CollectionFormat.Bru,
            );

            addTestItemAndAncestorsToTestTree(controller, collection, item);

            expect(getTestTreePaths(controller)).not.toContain(
                inTestTreeRoot("user"),
            );
            expect(getTestTreePaths(controller)).toContain(path);
        },
    );

    it("returns the item of the tree and keeps it when the item is added again", () => {
        const a = file(inTestTreeRoot("folder/a.bru"));
        const { controller, collection } = createCollectionForTestTree(
            [dir(inTestTreeRoot("folder")), a],
            CollectionFormat.Bru,
        );

        const first = addTestItemAndAncestorsToTestTree(
            controller,
            collection,
            a,
        );
        const second = addTestItemAndAncestorsToTestTree(
            controller,
            collection,
            a,
        );

        expect(first!.uri!.fsPath).toBe(inTestTreeRoot("folder/a.bru"));
        expect(second).toBe(first);
    });

    it("does not add an item that is not part of the collection", () => {
        const warn = jest.spyOn(console, "warn").mockImplementation(() => {});
        const { controller, collection } = createCollectionForTestTree(
            [],
            CollectionFormat.Bru,
        );

        addTestItemAndAncestorsToTestTree(
            controller,
            collection,
            file(inTestTreeRoot("unknown.bru")),
        );

        expect(getTestTreePaths(controller)).toEqual([root]);
        expect(warn).toHaveBeenCalled();
    });
});
