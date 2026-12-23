import { describe, it, expect } from "@jest/globals";
import {
    createCollectionWithEnvironments,
    createCollectionWithItems,
} from "../_testingUtils";
import { Collection } from "./collection";
import { CollectionDirectory } from "./collectionDirectory";
import { CollectionFormat } from "./interfaces";

describe("Collection.getEnvironmentInheritanceChain", () => {
    it("returns an empty chain when the environment does not extend anything", () => {
        const collection = createCollectionWithEnvironments(
            [{ name: "Base" }],
            CollectionFormat.Bru,
        );

        expect(collection.getEnvironmentInheritanceChain("Base")).toEqual([]);
    });

    it("returns the ordered chain of ancestors, nearest parent first", () => {
        const collection = createCollectionWithEnvironments(
            [
                { name: "Base" },
                { name: "Staging", extends: "Base" },
                { name: "Dev", extends: "Staging" },
            ],
            CollectionFormat.Bru,
        );

        expect(collection.getEnvironmentInheritanceChain("Dev")).toEqual([
            "Staging",
            "Base",
        ]);
    });

    it("stops instead of looping when the chain contains a cycle", () => {
        const collection = createCollectionWithEnvironments(
            [
                { name: "A", extends: "B" },
                { name: "B", extends: "A" },
            ],
            CollectionFormat.Bru,
        );

        expect(collection.getEnvironmentInheritanceChain("A")).toEqual(["B"]);
    });

    it("stops when the referenced environment does not exist", () => {
        const collection = createCollectionWithEnvironments(
            [{ name: "Dev", extends: "Unknown" }],
            CollectionFormat.Bru,
        );

        expect(collection.getEnvironmentInheritanceChain("Dev")).toEqual([
            "Unknown",
        ]);
    });
});

describe("Collection.getEnvironmentsExtending", () => {
    it("returns the environments directly extending the given one", () => {
        const collection = createCollectionWithEnvironments(
            [
                { name: "Base" },
                { name: "Staging", extends: "Base" },
                { name: "Dev", extends: "Base" },
                { name: "Other" },
            ],
            CollectionFormat.Bru,
        );

        expect(collection.getEnvironmentsExtending("Base").sort()).toEqual([
            "Dev",
            "Staging",
        ]);
    });

    it("returns an empty array when no environment extends it", () => {
        const collection = createCollectionWithEnvironments(
            [{ name: "Base" }],
            CollectionFormat.Bru,
        );

        expect(collection.getEnvironmentsExtending("Base")).toEqual([]);
    });
});

describe("Collection.getEnvironments", () => {
    it("strips the file extension matching the collection format from the environment names", () => {
        const bruCollection = createCollectionWithEnvironments(
            [{ name: "Dev" }],
            CollectionFormat.Bru,
        );
        const yamlCollection = createCollectionWithEnvironments(
            [{ name: "Dev" }],
            CollectionFormat.Yaml,
        );

        expect(
            bruCollection.getEnvironments().map((e) => e.environmentName),
        ).toEqual(["Dev"]);
        expect(
            yamlCollection.getEnvironments().map((e) => e.environmentName),
        ).toEqual(["Dev"]);
    });
});

describe("Collection.getStoredDataForPath", () => {
    it.each([
        {
            description: "a lower case drive letter (Windows)",
            rootDirectory: "C:\\coll",
            storedPath: "C:\\coll\\folder",
            searchedPath: "c:\\coll\\folder",
        },
        {
            description: "a trailing backslash (Windows)",
            rootDirectory: "C:\\coll",
            storedPath: "C:\\coll\\folder",
            searchedPath: "C:\\coll\\folder\\",
        },
        {
            description: "a trailing slash",
            rootDirectory: "/coll",
            storedPath: "/coll/folder",
            searchedPath: "/coll/folder/",
        },
    ])(
        "finds an item by a path with $description",
        ({ rootDirectory, storedPath, searchedPath }) => {
            const collection = createCollectionWithDirectories(rootDirectory, [
                new CollectionDirectory(storedPath),
            ]);

            expect(
                collection.getStoredDataForPath(searchedPath)?.item.getPath(),
            ).toBe(storedPath);
        },
    );

    it("finds the root directory", () => {
        const collection = createCollectionWithDirectories("/coll", []);

        expect(collection.getStoredDataForPath("/coll")?.item.getPath()).toBe(
            "/coll",
        );
    });

    it("returns undefined for a path that is not registered", () => {
        const collection = createCollectionWithDirectories("/coll", [
            new CollectionDirectory("/coll/folder"),
        ]);

        expect(collection.getStoredDataForPath("/coll/fold")).toBeUndefined();
    });
});

describe("Collection.addItem", () => {
    it("replaces an already registered item with the same path", () => {
        const collection = createCollectionWithDirectories("/coll", [
            new CollectionDirectory("/coll/folder"),
        ]);
        const replacement = new CollectionDirectory("/coll/folder/");

        collection.addItem({ item: replacement, additionalData: undefined });

        expect(getStoredPaths(collection)).toEqual(["/coll", "/coll/folder/"]);
    });
});

describe("Collection.getAllStoredDataForCollection", () => {
    it("returns the items in the order in which they were added", () => {
        const collection = createCollectionWithDirectories("/coll", [
            new CollectionDirectory("/coll/c"),
            new CollectionDirectory("/coll/a"),
            new CollectionDirectory("/coll/b"),
        ]);

        collection.removeTestItemIfRegistered("/coll/c");
        collection.addItem({
            item: new CollectionDirectory("/coll/c"),
            additionalData: undefined,
        });

        expect(getStoredPaths(collection)).toEqual([
            "/coll",
            "/coll/a",
            "/coll/b",
            "/coll/c",
        ]);
    });
});

describe("Collection.removeTestItemIfRegistered", () => {
    it("removes an item by a path with a lower case drive letter (Windows)", () => {
        const collection = createCollectionWithDirectories("C:\\coll", [
            new CollectionDirectory("C:\\coll\\folder"),
        ]);

        expect(collection.removeTestItemIfRegistered("c:\\coll\\folder")).toBe(
            true,
        );
        expect(getStoredPaths(collection)).toEqual(["C:\\coll"]);
    });

    it("returns false for a path that is not registered", () => {
        const collection = createCollectionWithDirectories("/coll", []);

        expect(collection.removeTestItemIfRegistered("/coll/folder")).toBe(
            false,
        );
        expect(getStoredPaths(collection)).toEqual(["/coll"]);
    });
});

describe("Collection.removeTestItemAndDescendants", () => {
    it("removes the descendants of a directory when the drive letter in the stored paths is lower case (Windows)", () => {
        const folder = new CollectionDirectory("c:\\coll\\folder");
        const collection = createCollectionWithDirectories("c:\\coll", [
            folder,
            new CollectionDirectory("c:\\coll\\folder\\sub"),
            new CollectionDirectory("c:\\coll\\other"),
        ]);

        collection.removeTestItemAndDescendants(folder);

        expect(getStoredPaths(collection)).toEqual([
            "c:\\coll",
            "c:\\coll\\other",
        ]);
    });

    it("does not remove sibling directories that share the name prefix of the removed one", () => {
        const folder = new CollectionDirectory("/coll/foo");
        const collection = createCollectionWithDirectories("/coll", [
            folder,
            new CollectionDirectory("/coll/foo/sub"),
            new CollectionDirectory("/coll/foobar"),
        ]);

        collection.removeTestItemAndDescendants(folder);

        expect(getStoredPaths(collection)).toEqual(["/coll", "/coll/foobar"]);
    });
});

function createCollectionWithDirectories(
    rootDirectory: string,
    directories: CollectionDirectory[],
) {
    return createCollectionWithItems<undefined>(
        directories,
        CollectionFormat.Bru,
        [],
        rootDirectory,
    ).collection;
}

function getStoredPaths(collection: Collection<undefined>) {
    return collection
        .getAllStoredDataForCollection()
        .map(({ item }) => item.getPath());
}
