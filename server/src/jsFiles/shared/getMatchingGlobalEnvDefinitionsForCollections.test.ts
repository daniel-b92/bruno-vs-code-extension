import { describe, it, expect } from "@jest/globals";
import { CollectionFormat } from "@global_shared";
import {
    createBrunoWorkspace,
    createCollectionWithEnvironments,
} from "@global_shared/_testingUtils";
import { getMatchingGlobalEnvDefinitionsForCollections } from "./getMatchingGlobalEnvDefinitionsForCollections";

describe("getMatchingGlobalEnvDefinitionsForCollections", () => {
    it("assigns the names of the workspaces if the collections belong to different ones", () => {
        const result = getMatchingGlobalEnvDefinitionsForCollections(
            [
                getCollection("/a/colA", "/a/ws", "Workspace B"),
                getCollection("/b/colB", "/b/ws", "Workspace A"),
            ],
            undefined,
        );

        expect(result.map(({ collectionName }) => collectionName)).toEqual([
            "Workspace A",
            "Workspace B",
        ]);
    });

    it("does not assign workspace names if all collections belong to the same workspace", () => {
        const result = getMatchingGlobalEnvDefinitionsForCollections(
            [
                getCollection("/ws/colA", "/ws", "Workspace"),
                getCollection("/ws/colB", "/ws", "Workspace"),
            ],
            undefined,
        );

        expect(result).toHaveLength(1);
        expect(result[0].collectionName).toBeUndefined();
    });

    it("uses the root directory as name if multiple workspaces share the same name", () => {
        const result = getMatchingGlobalEnvDefinitionsForCollections(
            [
                getCollection("/a/colA", "/a/ws", "Same"),
                getCollection("/b/colB", "/b/ws", "Same"),
                getCollection("/c/colC", "/c/ws", "Other"),
            ],
            undefined,
        );

        expect(result.map(({ collectionName }) => collectionName)).toEqual([
            "/a/ws",
            "/b/ws",
            "Other",
        ]);
    });

    it("assigns the name of the workspace if only some collections belong to one", () => {
        const result = getMatchingGlobalEnvDefinitionsForCollections(
            [
                getCollection("/ws/colA", "/ws", "Workspace"),
                {
                    collection: createCollectionWithEnvironments(
                        [],
                        CollectionFormat.Bru,
                        "/other/none",
                    ),
                },
            ],
            undefined,
        );

        expect(result.map(({ collectionName }) => collectionName)).toEqual([
            "Workspace",
        ]);
    });

    it("returns nothing for collections without a Bruno workspace", () => {
        const result = getMatchingGlobalEnvDefinitionsForCollections(
            [
                {
                    collection: createCollectionWithEnvironments(
                        [],
                        CollectionFormat.Bru,
                        "/ws/none",
                    ),
                },
            ],
            undefined,
        );

        expect(result).toEqual([]);
    });
});

function getCollection(
    rootDirectory: string,
    workspaceRoot: string,
    workspaceName: string,
) {
    return {
        collection: createCollectionWithEnvironments(
            [],
            CollectionFormat.Bru,
            rootDirectory,
            {
                brunoWorkspace: createBrunoWorkspace({
                    rootDirectory: workspaceRoot,
                    name: workspaceName,
                    globalEnvironments: [
                        {
                            name: "dev",
                            variables: [{ key: "token", value: "v" }],
                        },
                    ],
                }),
            },
        ),
    };
}
