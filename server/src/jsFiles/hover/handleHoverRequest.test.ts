import { describe, it, expect } from "@jest/globals";
import { join } from "path";
import { pathToFileURL } from "url";
import { CollectionFormat, Position } from "@global_shared";
import {
    createBrunoWorkspace,
    createCollectionWithEnvironments,
    createCollectionWithTenantAndFolderVariables,
    getHoverText,
    absolutePath,
} from "@global_shared/_testingUtils";
import { getJsBaseRequest } from "../../shared/_testingUtils/languageRequestTestUtils";
import {
    handleHoverRequest,
    handleHoverRequestForJsFileInContextRoot,
} from "./handleHoverRequest";
import { TypedCollectionItemProvider } from "../../shared";

describe("handleHoverRequest for JS files", () => {
    it.each(["getEnvVar", "hasEnvVar"])(
        "shows no collection column for %s within a collection",
        (functionName) => {
            const result = handleHoverRequest({
                baseRequest: getBaseRequest(`bru.${functionName}("token")`),
                collection: getCollection("/ws/colA", "a-value"),
                itemProvider: {} as TypedCollectionItemProvider,
            });

            expect(getHoverText(result)).toContain("`a-value`");
            expect(getHoverText(result)).not.toContain("collection");
        },
    );

    it.each(["getEnvVar", "hasEnvVar"])(
        "shows the values of all collections for %s within a shared context root",
        async (functionName) => {
            const result = await handleHoverRequestForJsFileInContextRoot({
                baseRequest: getBaseRequest(`bru.${functionName}("token")`),
                collections: [
                    { collection: getCollection("/ws/colB", "b-value") },
                    { collection: getCollection("/ws/colA", "a-value") },
                ],
            });

            const text = getHoverText(result);
            expect(text).toContain("| value | collection |");
            expect(text.indexOf("a-value")).toBeLessThan(
                text.indexOf("b-value"),
            );
        },
    );

    it("escapes a pipe in a value of the environment variable hover table", () => {
        const result = handleHoverRequest({
            baseRequest: getBaseRequest('bru.getEnvVar("token")'),
            collection: getCollection("/ws/colA", "a|b"),
            itemProvider: {} as TypedCollectionItemProvider,
        });

        const text = getHoverText(result);
        expect(text).toContain("| `a\\|b` | `dev` |");
        expect(text).not.toContain("| `a|b` |");
    });

    it.each([
        "getCollectionVar",
        "hasCollectionVar",
        "setCollectionVar",
        "deleteCollectionVar",
    ])(
        "shows the definition in the collection settings for %s within a collection",
        (functionName) => {
            const result = handleHoverRequest({
                baseRequest: getBaseRequest(
                    `bru.${functionName}("tenant")`,
                    absolutePath("collection/lib/script.js"),
                ),
                collection: createCollectionWithTenantAndFolderVariables(),
                itemProvider: {} as TypedCollectionItemProvider,
            });

            expect(getHoverText(result)).toContain(
                `| \`${join("..", "..")}\` | \`vars:pre-request\` |`,
            );
        },
    );

    it("returns undefined for 'bru.getCollectionVar' with a variable of an ancestor folder", () => {
        const result = handleHoverRequest({
            baseRequest: getBaseRequest(
                'bru.getCollectionVar("folderVar")',
                absolutePath("collection/lib/script.js"),
            ),
            collection: createCollectionWithTenantAndFolderVariables(),
            itemProvider: {} as TypedCollectionItemProvider,
        });

        expect(result).toBeUndefined();
    });

    it("returns undefined for 'bru.getCollectionVar' within a shared context root", async () => {
        const result = await handleHoverRequestForJsFileInContextRoot({
            baseRequest: getBaseRequest('bru.getCollectionVar("tenant")'),
            collections: [
                { collection: createCollectionWithTenantAndFolderVariables() },
            ],
        });

        expect(result).toBeUndefined();
    });

    it("returns undefined if no collection defines the variable", async () => {
        const result = await handleHoverRequestForJsFileInContextRoot({
            baseRequest: getBaseRequest('bru.getEnvVar("unknown")'),
            collections: [{ collection: getCollection("/ws/colA", "v") }],
        });

        expect(result).toBeUndefined();
    });

    it.each(["hasVar"])(
        "returns no environment-variable hover for %s",
        async (functionName) => {
            const result = await handleHoverRequestForJsFileInContextRoot({
                baseRequest: getBaseRequest(`bru.${functionName}("token")`),
                collections: [{ collection: getCollection("/ws/colA", "v") }],
            });

            expect(result).toBeUndefined();
        },
    );
});

describe("handleHoverRequest for JS files: global environment variables", () => {
    const brunoWorkspace = createBrunoWorkspace({
        name: "My workspace",
        globalEnvironments: [
            {
                name: "dev",
                variables: [
                    { key: "globalToken", value: "dev-value" },
                    { key: "apiKey", value: "not-stored", secret: true },
                ],
            },
        ],
    });

    it.each(["getGlobalEnvVar", "hasGlobalEnvVar", "deleteGlobalEnvVar"])(
        "shows the definitions in the global environments for %s within a collection",
        (functionName) => {
            const result = handleHoverRequest({
                baseRequest: getBaseRequest(
                    `bru.${functionName}("globalToken")`,
                ),
                collection: getCollectionWithWorkspace(brunoWorkspace),
                itemProvider: {} as TypedCollectionItemProvider,
            });

            const text = getHoverText(result);
            expect(text).toContain(
                "**Global environment variable definitions:**",
            );
            expect(text).toContain("`dev-value`");
            expect(text).not.toContain("configured");
            expect(text).not.toContain("workspace |");
        },
    );

    it("shows secret variables without value", () => {
        const result = handleHoverRequest({
            baseRequest: getBaseRequest('bru.getGlobalEnvVar("apiKey")'),
            collection: getCollectionWithWorkspace(brunoWorkspace),
            itemProvider: {} as TypedCollectionItemProvider,
        });

        expect(getHoverText(result)).toContain("_secret_");
        expect(getHoverText(result)).not.toContain("not-stored");
    });

    it("shows no hover for a collection without Bruno workspace or for an unknown variable", () => {
        const withoutWorkspace = handleHoverRequest({
            baseRequest: getBaseRequest('bru.getGlobalEnvVar("globalToken")'),
            collection: getCollection("/ws/colA", "v"),
            itemProvider: {} as TypedCollectionItemProvider,
        });
        const unknown = handleHoverRequest({
            baseRequest: getBaseRequest('bru.getGlobalEnvVar("unknown")'),
            collection: getCollectionWithWorkspace(brunoWorkspace),
            itemProvider: {} as TypedCollectionItemProvider,
        });

        expect(withoutWorkspace).toBeUndefined();
        expect(unknown).toBeUndefined();
    });

    it("shows the name of the workspace in a shared context root only if there are multiple", async () => {
        const other = createBrunoWorkspace({
            rootDirectory: "/other",
            name: "Other",
            globalEnvironments: [
                {
                    name: "dev",
                    variables: [{ key: "globalToken", value: "o" }],
                },
            ],
        });
        const getText = async (...workspaces: (typeof other | undefined)[]) =>
            getHoverText(
                await handleHoverRequestForJsFileInContextRoot({
                    baseRequest: getBaseRequest(
                        'bru.getGlobalEnvVar("globalToken")',
                    ),
                    collections: workspaces.map((workspace, index) => ({
                        collection: createCollectionWithEnvironments(
                            [],
                            CollectionFormat.Bru,
                            `/ws/col${index}`,
                            { brunoWorkspace: workspace },
                        ),
                    })),
                }),
            );

        const single = await getText(brunoWorkspace, brunoWorkspace);
        const multiple = await getText(brunoWorkspace, other);

        expect(single).not.toContain("| workspace |");
        expect(single.match(/`dev-value`/g)).toHaveLength(1);
        expect(multiple).toContain("| value | workspace | environment |");
        expect(multiple).toContain("`Other`");
        expect(multiple).toContain("`My workspace`");
    });

    it("shows the name of the workspace in a shared context root if only some of the collections belong to one", async () => {
        const result = await handleHoverRequestForJsFileInContextRoot({
            baseRequest: getBaseRequest('bru.getGlobalEnvVar("globalToken")'),
            collections: [brunoWorkspace, undefined].map(
                (workspace, index) => ({
                    collection: createCollectionWithEnvironments(
                        [],
                        CollectionFormat.Bru,
                        `/ws/col${index}`,
                        { brunoWorkspace: workspace },
                    ),
                }),
            ),
        });

        const text = getHoverText(result);
        expect(text).toContain("| value | workspace | environment |");
        expect(text).toContain("`My workspace`");
    });

    it("tells workspaces with the same name apart in a shared context root", async () => {
        const sameName = (rootDirectory: string, value: string) =>
            createBrunoWorkspace({
                rootDirectory,
                name: "Same name",
                globalEnvironments: [
                    {
                        name: "dev",
                        variables: [{ key: "globalToken", value }],
                    },
                ],
            });

        const result = await handleHoverRequestForJsFileInContextRoot({
            baseRequest: getBaseRequest('bru.getGlobalEnvVar("globalToken")'),
            collections: [
                sameName("/a/ws", "a-value"),
                sameName("/b/ws", "b-value"),
            ].map((workspace, index) => ({
                collection: createCollectionWithEnvironments(
                    [],
                    CollectionFormat.Bru,
                    `/ws/col${index}`,
                    { brunoWorkspace: workspace },
                ),
            })),
        });

        const text = getHoverText(result);
        expect(text).toContain("`/a/ws`");
        expect(text).toContain("`/b/ws`");
        expect(text).not.toContain("Same name");
    });
});

describe("handleHoverRequest for JS files: bru.getProcessEnv", () => {
    it("shows the '.env' file of the collection, but no value", () => {
        const result = handleHoverRequest({
            baseRequest: getBaseRequest('bru.getProcessEnv("TOKEN")'),
            collection: getCollectionWithProcessEnv("/ws/colA", ["TOKEN"]),
            itemProvider: {} as TypedCollectionItemProvider,
        });

        expect(getHoverText(result)).toContain("`TOKEN`");
        expect(getHoverText(result)).toContain(
            pathToFileURL("/ws/colA/.env").href,
        );
        expect(getHoverText(result)).not.toContain("collection `");
    });

    it("names the Bruno workspace of a '.env' file only if the collections of a shared context root do not belong to the same one", async () => {
        const getText = async (...workspaces: (string | undefined)[]) =>
            getHoverText(
                await handleHoverRequestForJsFileInContextRoot({
                    baseRequest: getBaseRequest('bru.getProcessEnv("TOKEN")'),
                    collections: workspaces.map((name, index) => ({
                        collection: createCollectionWithEnvironments(
                            [],
                            CollectionFormat.Bru,
                            `/ws/col${index}`,
                            {
                                brunoWorkspace: name
                                    ? createBrunoWorkspace({
                                          rootDirectory: `/${name}`,
                                          name,
                                          processEnvKeys: ["TOKEN"],
                                      })
                                    : undefined,
                            },
                        ),
                    })),
                }),
            );

        const same = await getText("Workspace");
        const different = await getText("First", "Second", undefined);

        expect(same).toContain("(workspace)");
        expect(same).not.toContain("Workspace`");
        expect(different).toContain("(workspace `First`)");
        expect(different).toContain("(workspace `Second`)");
    });

    it("shows no hover for an unknown key", () => {
        const result = handleHoverRequest({
            baseRequest: getBaseRequest('bru.getProcessEnv("TOKEN")'),
            collection: getCollectionWithProcessEnv("/ws/colA", ["OTHER"]),
            itemProvider: {} as TypedCollectionItemProvider,
        });

        expect(result).toBeUndefined();
    });

    it("shows the '.env' files of all collections that define the key within a shared context root", async () => {
        const result = await handleHoverRequestForJsFileInContextRoot({
            baseRequest: getBaseRequest('bru.getProcessEnv("TOKEN")'),
            collections: [
                {
                    collection: getCollectionWithProcessEnv("/ws/colA", [
                        "TOKEN",
                    ]),
                },
                {
                    collection: getCollectionWithProcessEnv("/ws/colB", [
                        "TOKEN",
                    ]),
                },
                {
                    collection: getCollectionWithProcessEnv("/ws/colC", [
                        "OTHER",
                    ]),
                },
            ],
        });

        const text = getHoverText(result);
        expect(text).toContain(pathToFileURL("/ws/colA/.env").href);
        expect(text).toContain(pathToFileURL("/ws/colB/.env").href);
        expect(text).not.toContain("colC");
        expect(text).toContain("collection `colA`");
    });
});

function getCollectionWithWorkspace(
    brunoWorkspace: ReturnType<typeof createBrunoWorkspace>,
) {
    return createCollectionWithEnvironments(
        [],
        CollectionFormat.Bru,
        "/ws/colA",
        { brunoWorkspace },
    );
}

function getCollection(rootDirectory: string, value: string) {
    return createCollectionWithEnvironments(
        [{ name: "dev", variables: [{ key: "token", value }] }],
        CollectionFormat.Bru,
        rootDirectory,
    );
}

function getBaseRequest(
    text = 'bru.getEnvVar("token")',
    filePath = "/ws/shared/script.js",
) {
    return getJsBaseRequest(
        text,
        new Position(0, text.indexOf('"') + 2),
        filePath,
    );
}

function getCollectionWithProcessEnv(rootDirectory: string, keys: string[]) {
    return createCollectionWithEnvironments(
        [],
        CollectionFormat.Bru,
        rootDirectory,
        { processEnvKeys: keys },
    );
}
