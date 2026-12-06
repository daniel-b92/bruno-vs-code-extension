import { describe, it, expect } from "@jest/globals";
import { CollectionFormat, Position, TextDocumentHelper } from "@global_shared";
import {
    createCollectionWithEnvironments,
    createCollectionWithTenantAndFolderVariables,
    getHoverText,
} from "@global_shared/_testingUtils";
import { CancellationToken } from "vscode-languageserver";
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
                    "/collection/lib/script.js",
                ),
                collection: createCollectionWithTenantAndFolderVariables(),
                itemProvider: {} as TypedCollectionItemProvider,
            });

            expect(getHoverText(result)).toContain(
                "| `../..` | `vars:pre-request` |",
            );
        },
    );

    it("returns undefined for 'bru.getCollectionVar' with a variable of an ancestor folder", () => {
        const result = handleHoverRequest({
            baseRequest: getBaseRequest(
                'bru.getCollectionVar("folderVar")',
                "/collection/lib/script.js",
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

    it.each(["hasVar", "hasGlobalEnvVar", "deleteGlobalEnvVar"])(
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

describe("handleHoverRequest for JS files: bru.getProcessEnv", () => {
    it("shows the '.env' file of the collection, but no value", () => {
        const result = handleHoverRequest({
            baseRequest: getBaseRequest('bru.getProcessEnv("TOKEN")'),
            collection: getCollectionWithProcessEnv("/ws/colA", ["TOKEN"]),
            itemProvider: {} as TypedCollectionItemProvider,
        });

        expect(getHoverText(result)).toContain("`TOKEN`");
        expect(getHoverText(result)).toContain("file:///ws/colA/.env");
        expect(getHoverText(result)).not.toContain("collection `");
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
        expect(text).toContain("file:///ws/colA/.env");
        expect(text).toContain("file:///ws/colB/.env");
        expect(text).not.toContain("colC");
        expect(text).toContain("collection `colA`");
    });
});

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
    return {
        filePath,
        documentHelper: new TextDocumentHelper(text),
        position: new Position(0, text.indexOf('"') + 2),
        token: CancellationToken.None,
    };
}

function getCollectionWithProcessEnv(rootDirectory: string, keys: string[]) {
    return createCollectionWithEnvironments(
        [],
        CollectionFormat.Bru,
        rootDirectory,
        keys,
    );
}
