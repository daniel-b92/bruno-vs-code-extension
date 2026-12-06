import { describe, it, expect } from "@jest/globals";
import { CollectionFormat } from "@global_shared";
import {
    createBrunoWorkspace,
    createCollectionWithEnvironments,
} from "@global_shared/_testingUtils";
import { getBrunoWorkspaceNamesForDisplay } from "./getBrunoWorkspaceNamesForDisplay";

describe("getBrunoWorkspaceNamesForDisplay", () => {
    const workspaceA = createBrunoWorkspace({
        rootDirectory: "/a/ws",
        name: "A",
    });
    const workspaceB = createBrunoWorkspace({
        rootDirectory: "/b/ws",
        name: "B",
    });

    it.each([
        ["a single collection", [getCollection("/x/c1", workspaceA)]],
        ["a single collection without workspace", [getCollection("/x/c1")]],
        [
            "collections of the same workspace",
            [
                getCollection("/x/c1", workspaceA),
                getCollection("/x/c2", workspaceA),
            ],
        ],
        [
            "collections without workspace",
            [getCollection("/x/c1"), getCollection("/x/c2")],
        ],
    ])("should return no names for %s", (_, collections) => {
        expect(getBrunoWorkspaceNamesForDisplay(collections).size).toBe(0);
    });

    it("should return the names of the workspaces of different collections", () => {
        const result = getBrunoWorkspaceNamesForDisplay([
            getCollection("/x/c1", workspaceA),
            getCollection("/x/c2", workspaceB),
        ]);

        expect([...result.values()].sort()).toEqual(["A", "B"]);
    });

    it("should return the names if only some collections belong to a workspace", () => {
        const result = getBrunoWorkspaceNamesForDisplay([
            getCollection("/x/c1", workspaceA),
            getCollection("/x/c2"),
        ]);

        expect([...result.values()]).toEqual(["A"]);
    });

    it("should use the root directories if multiple workspaces share the same name", () => {
        const result = getBrunoWorkspaceNamesForDisplay([
            getCollection(
                "/x/c1",
                createBrunoWorkspace({ rootDirectory: "/a/ws", name: "Same" }),
            ),
            getCollection(
                "/x/c2",
                createBrunoWorkspace({ rootDirectory: "/b/ws", name: "Same" }),
            ),
            getCollection(
                "/x/c3",
                createBrunoWorkspace({ rootDirectory: "/c/ws", name: "Other" }),
            ),
        ]);

        expect([...result.values()].sort()).toEqual([
            "/a/ws",
            "/b/ws",
            "Other",
        ]);
    });
});

function getCollection(
    rootDirectory: string,
    brunoWorkspace?: ReturnType<typeof createBrunoWorkspace>,
) {
    return {
        collection: createCollectionWithEnvironments(
            [],
            CollectionFormat.Bru,
            rootDirectory,
            { brunoWorkspace },
        ),
    };
}
