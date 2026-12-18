import { describe, it, expect } from "@jest/globals";
import { CollectionFormat, Position, TextDocumentHelper } from "@global_shared";
import { createCollectionWithEnvironments } from "@global_shared/_testingUtils";
import { CancellationToken } from "vscode-languageserver";
import { TypedCollectionItemProvider } from "../shared";
import { createLanguageFeatureSettings } from "../shared/_testingUtils/languageFeatureSettingsTestUtils";
import { JsLanguageFeatures } from "./jsLanguageFeatures";

describe("JsLanguageFeatures", () => {
    const filePath = "/ws/shared/script.js";

    describe("getCompletions and getHover", () => {
        it("use the collection of the file", async () => {
            const collection = createCollection("/ws/colA", ["token"]);
            const features = createFeatures([]);
            const request = { baseRequest: baseRequest(), collection };

            const completions = await features.getCompletions(request);
            const hover = await features.getHover({
                ...request,
                baseRequest: baseRequest(),
            });

            expect(completions?.map(({ label }) => label)).toEqual(["token"]);
            expect(hover).toBeDefined();
        });

        it("use all collections with a context root containing the file, if the file is not part of a collection", async () => {
            const features = createFeatures([
                createCollection("/ws/colA", ["token", "tokenA"]),
                createCollection("/ws/colB", ["token", "tokenB"]),
            ]);

            const completions = await features.getCompletions({
                baseRequest: baseRequest(),
                collection: undefined,
            });
            const hover = await features.getHover({
                baseRequest: baseRequest(),
                collection: undefined,
            });

            expect(completions?.map(({ label }) => label).sort()).toEqual([
                "token",
                "tokenA",
                "tokenB",
            ]);
            expect(hover).toBeDefined();
        });

        it("return undefined if the file is neither part of a collection nor of a context root", async () => {
            const features = createFeatures([]);
            const request = {
                baseRequest: baseRequest(),
                collection: undefined,
            };

            expect(await features.getCompletions(request)).toBeUndefined();
            expect(await features.getHover(request)).toBeUndefined();
        });
    });

    describe("unsupported features", () => {
        it("are explicitly empty", async () => {
            const features = createFeatures([]);

            expect(await features.getDiagnostics()).toEqual([]);
            expect(await features.getCodeActions()).toEqual([]);
            expect(await features.format()).toBeUndefined();
            expect(await features.getEditsOnWillSave()).toEqual([]);
        });
    });

    /** The cursor is within the variable name by default. */
    function baseRequest(characterOffsetInName = 17) {
        return {
            filePath,
            documentHelper: new TextDocumentHelper('bru.getEnvVar("token")'),
            position: new Position(0, characterOffsetInName),
            token: CancellationToken.None,
        };
    }

    function createFeatures(
        collectionsWithContextRoot: ReturnType<typeof createCollection>[],
    ) {
        return new JsLanguageFeatures(
            {
                getCollectionsWithAdditionalContextRootContainingItem: () =>
                    collectionsWithContextRoot,
            } as unknown as TypedCollectionItemProvider,
            createLanguageFeatureSettings(),
        );
    }
});

function createCollection(rootDirectory: string, variables: string[]) {
    return createCollectionWithEnvironments(
        [
            {
                name: "dev",
                variables: variables.map((key) => ({ key, value: "x" })),
            },
        ],
        CollectionFormat.Bru,
        rootDirectory,
    );
}
