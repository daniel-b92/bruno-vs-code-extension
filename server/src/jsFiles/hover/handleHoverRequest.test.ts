import { describe, it, expect } from "@jest/globals";
import {
    CollectionDirectory,
    CollectionFormat,
    Position,
    TextDocumentHelper,
} from "@global_shared";
import {
    createCollectionWithEnvironments,
    createCollectionWithParsedFiles,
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
                collection: getCollectionWithScriptVariables(),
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
            collection: getCollectionWithScriptVariables(),
            itemProvider: {} as TypedCollectionItemProvider,
        });

        expect(result).toBeUndefined();
    });

    it("returns undefined for 'bru.getCollectionVar' within a shared context root", async () => {
        const result = await handleHoverRequestForJsFileInContextRoot({
            baseRequest: getBaseRequest('bru.getCollectionVar("tenant")'),
            collections: [{ collection: getCollectionWithScriptVariables() }],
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

function getCollection(rootDirectory: string, value: string) {
    return createCollectionWithEnvironments(
        [{ name: "dev", variables: [{ key: "token", value }] }],
        CollectionFormat.Bru,
        rootDirectory,
    );
}

function getCollectionWithScriptVariables() {
    return createCollectionWithParsedFiles(
        [
            {
                item: new CollectionDirectory(
                    "/collection",
                    "/collection/collection.bru",
                ),
                content: "vars:pre-request {\n  tenant: acme\n}\n",
            },
            {
                item: new CollectionDirectory(
                    "/collection/lib",
                    "/collection/lib/folder.bru",
                    1,
                ),
                content: "vars:pre-request {\n  folderVar: x\n}\n",
            },
        ],
        CollectionFormat.Bru,
    ).collection;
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
