import { describe, it, expect, jest, afterEach } from "@jest/globals";
import {
    createCollectionWithTestItems,
    createDirectoryItem as dir,
    createRequestFileItem as file,
    getTestTreePaths,
    testTreeRoot as root,
} from "../../_testingUtils";
import { addTestItemAndAncestorsToTestTree } from "./addTestItemAndAncestorsToTestTree";

describe("addTestItemAndAncestorsToTestTree", () => {
    afterEach(() => {
        jest.restoreAllMocks();
    });

    it("adds an item below the collection root", () => {
        const a = file("/collection/a.bru");
        const { controller, collection } = createCollectionWithTestItems([a]);

        addTestItemAndAncestorsToTestTree(controller, collection, a);

        expect(getTestTreePaths(controller)).toEqual([
            root,
            "/collection/a.bru",
        ]);
    });

    it("adds all missing ancestor directories", () => {
        const a = file("/collection/outer/inner/a.bru");
        const { controller, collection } = createCollectionWithTestItems([
            dir("/collection/outer"),
            dir("/collection/outer/inner"),
            a,
        ]);

        addTestItemAndAncestorsToTestTree(controller, collection, a);

        expect(getTestTreePaths(controller)).toEqual([
            root,
            "/collection/outer",
            "/collection/outer/inner",
            "/collection/outer/inner/a.bru",
        ]);
    });

    it("keeps the items that are already part of the tree", () => {
        const a = file("/collection/folder/a.bru");
        const b = file("/collection/folder/b.bru");
        const { controller, collection } = createCollectionWithTestItems([
            dir("/collection/folder"),
            a,
            b,
        ]);

        addTestItemAndAncestorsToTestTree(controller, collection, a);
        addTestItemAndAncestorsToTestTree(controller, collection, b);

        expect(getTestTreePaths(controller)).toEqual([
            root,
            "/collection/folder",
            "/collection/folder/a.bru",
            "/collection/folder/b.bru",
        ]);
    });

    it.each(["/collection/users/get.bru", "/collection/user.bru"])(
        "does not add a directory, whose name is only a prefix of the path '%s'",
        (path) => {
            const item = file(path);
            const { controller, collection } = createCollectionWithTestItems([
                dir("/collection/user"),
                dir("/collection/users"),
                item,
            ]);

            addTestItemAndAncestorsToTestTree(controller, collection, item);

            expect(getTestTreePaths(controller)).not.toContain(
                "/collection/user",
            );
            expect(getTestTreePaths(controller)).toContain(path);
        },
    );

    it("does not add an item that is not part of the collection", () => {
        const warn = jest.spyOn(console, "warn").mockImplementation(() => {});
        const { controller, collection } = createCollectionWithTestItems([]);

        addTestItemAndAncestorsToTestTree(
            controller,
            collection,
            file("/collection/unknown.bru"),
        );

        expect(getTestTreePaths(controller)).toEqual([root]);
        expect(warn).toHaveBeenCalled();
    });
});
