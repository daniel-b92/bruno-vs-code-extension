import { describe, it, expect } from "@jest/globals";
import { CollectionFormat } from "@global_shared";
import {
    createBrunoWorkspace,
    createCollectionWithEnvironments,
    absolutePath,
} from "@global_shared/_testingUtils";
import { getProcessEnvKeysForCollections } from "./getProcessEnvKeysForCollections";

describe("getProcessEnvKeysForCollections", () => {
    it("returns the keys of the collection first and then the ones of its Bruno workspace", () => {
        const result = getProcessEnvKeysForCollections([
            {
                collection: getCollection(
                    absolutePath("ws/a"),
                    ["A", "SHARED"],
                    {
                        processEnvKeys: ["W", "SHARED"],
                        name: "My workspace",
                    },
                ),
            },
        ]);

        expect(result).toEqual([
            {
                key: "A",
                sources: [
                    {
                        envFilePath: absolutePath("ws/a/.env"),
                        isBrunoWorkspaceFile: false,
                    },
                ],
            },
            {
                key: "SHARED",
                sources: [
                    {
                        envFilePath: absolutePath("ws/a/.env"),
                        isBrunoWorkspaceFile: false,
                    },
                    {
                        envFilePath: absolutePath("workspace/.env"),
                        isBrunoWorkspaceFile: true,
                    },
                ],
            },
            {
                key: "W",
                sources: [
                    {
                        envFilePath: absolutePath("workspace/.env"),
                        isBrunoWorkspaceFile: true,
                    },
                ],
            },
        ]);
    });

    it("passes the name of the Bruno workspace to the sources of its file", () => {
        const result = getProcessEnvKeysForCollections([
            {
                collection: getCollection(absolutePath("ws/a"), [], {
                    processEnvKeys: ["W"],
                }),
                brunoWorkspaceName: "My workspace",
            },
        ]);

        expect(result[0].sources).toEqual([
            {
                envFilePath: absolutePath("workspace/.env"),
                isBrunoWorkspaceFile: true,
                brunoWorkspaceName: "My workspace",
            },
        ]);
    });

    it("lists the file of a Bruno workspace once, even if it is shared by multiple collections", () => {
        const workspace = createBrunoWorkspace({ processEnvKeys: ["W"] });

        const [{ sources }] = getProcessEnvKeysForCollections([
            {
                collection: getCollection(
                    absolutePath("ws/a"),
                    ["W"],
                    workspace,
                ),
            },
            {
                collection: getCollection(
                    absolutePath("ws/b"),
                    ["W"],
                    workspace,
                ),
            },
        ]);

        expect(sources.map(({ envFilePath }) => envFilePath)).toEqual([
            absolutePath("ws/a/.env"),
            absolutePath("ws/b/.env"),
            absolutePath("workspace/.env"),
        ]);
    });

    it("lists the same file once, if the paths only differ in the case of the drive letter (Windows)", () => {
        const workspace = createBrunoWorkspace({
            rootDirectory: "c:\\ws",
            processEnvKeys: ["K"],
        });

        const [{ sources }] = getProcessEnvKeysForCollections([
            { collection: getCollection("C:\\ws", ["K"], workspace) },
        ]);

        expect(sources).toHaveLength(1);
        expect(sources[0].isBrunoWorkspaceFile).toBe(false);
    });

    it("returns nothing for collections without any '.env' file", () => {
        expect(
            getProcessEnvKeysForCollections([
                { collection: getCollection(absolutePath("ws/a")) },
            ]),
        ).toEqual([]);
    });
});

function getCollection(
    rootDirectory: string,
    processEnvKeys?: string[],
    workspaceOrOptions?:
        | ReturnType<typeof createBrunoWorkspace>
        | Parameters<typeof createBrunoWorkspace>[0],
) {
    const brunoWorkspace =
        workspaceOrOptions === undefined
            ? undefined
            : "getProcessEnvFile" in workspaceOrOptions
              ? workspaceOrOptions
              : createBrunoWorkspace(workspaceOrOptions);

    return createCollectionWithEnvironments(
        [],
        CollectionFormat.Bru,
        rootDirectory,
        { processEnvKeys, brunoWorkspace },
    );
}
