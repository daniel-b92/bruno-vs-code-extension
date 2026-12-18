import { describe, it, expect } from "@jest/globals";
import { CollectionFormat, Position, TextDocumentHelper } from "@global_shared";
import { CancellationToken, Diagnostic } from "vscode-languageserver";
import { TextDocument } from "vscode-languageserver-textdocument";
import {
    LanguageFeatureSettingsOptions,
    createSequencePrefixDiagnostic,
    isSequencePrefixDiagnostic,
    useLanguageFeaturesForTemporaryCollections,
} from "../shared/_testingUtils/languageFeaturesTestUtils";
import { BruLanguageFeatures } from "./bruLanguageFeatures";
import { RelevantWithinAssertBlockDiagnosticCode } from "./diagnostics/shared/diagnosticCodes/relevantWithinAssertBlockDiagnosticCodeEnum";

describe("BruLanguageFeatures", () => {
    const setUpFeatures = useLanguageFeaturesForTemporaryCollections(
        (itemProvider, settings) =>
            new BruLanguageFeatures(itemProvider, settings),
    );

    const requestContent = `meta {
  name: foo
  type: http
  seq: 10
}

get {
  url: http://localhost/a
}
`;
    const appContent = `meta {
  name: app
  type: app
  seq: 20
}
`;

    describe("getDiagnostics", () => {
        it("returns the sequence prefix diagnostics only if prefixing the names with the sequence is enabled", async () => {
            const { features, collection, path } = await setUp({
                "request.bru": requestContent,
            });
            const enabledFeatures = await setUp(
                { "request.bru": requestContent },
                { sequencePrefixEnabled: true },
            );

            const withoutSetting = await features.getDiagnostics({
                filePath: path("request.bru"),
                collection,
                content: requestContent,
            });
            const withSetting = await enabledFeatures.features.getDiagnostics({
                filePath: enabledFeatures.path("request.bru"),
                collection: enabledFeatures.collection,
                content: requestContent,
            });

            expect(
                withoutSetting.filter(isSequencePrefixDiagnostic),
            ).toHaveLength(0);
            expect(withSetting.filter(isSequencePrefixDiagnostic)).toHaveLength(
                1,
            );
        });

        it("returns no diagnostics for files that are not part of a collection", async () => {
            const { features, path } = await setUp({
                "request.bru": requestContent,
            });

            expect(
                await features.getDiagnostics({
                    filePath: path("request.bru"),
                    collection: undefined,
                    content: requestContent,
                }),
            ).toEqual([]);
        });

        it("returns no diagnostics for files that don't exist", async () => {
            const { features, collection, path } = await setUp();

            expect(
                await features.getDiagnostics({
                    filePath: path("missing.bru"),
                    collection,
                    content: requestContent,
                }),
            ).toEqual([]);
        });
    });

    describe("getCodeActions", () => {
        it("returns the quick fixes for the diagnostics of request files", async () => {
            const { features, collection, path } = await setUp({
                "request.bru": requestContent,
            });

            const actions = await features.getCodeActions({
                uri: "file:///request.bru",
                filePath: path("request.bru"),
                collection,
                fileContent: requestContent,
                diagnostics: [
                    createSequencePrefixDiagnostic(CollectionFormat.Bru),
                    misspelledOperatorDiagnostic(),
                ],
            });

            expect(actions.map(({ title }) => title)).toEqual([
                "Rename to 'new-name.bru' to match the sequence",
                "Replace with operator 'eq'",
            ]);
        });

        it("only returns the sequence prefix quick fixes for files other than request files", async () => {
            const { features, collection, path } = await setUp({
                "app.bru": appContent,
            });

            const actions = await features.getCodeActions({
                uri: "file:///app.bru",
                filePath: path("app.bru"),
                collection,
                fileContent: appContent,
                diagnostics: [
                    createSequencePrefixDiagnostic(CollectionFormat.Bru),
                    misspelledOperatorDiagnostic(),
                ],
            });

            expect(actions.map(({ title }) => title)).toEqual([
                "Rename to 'new-name.bru' to match the sequence",
            ]);
        });

        it("returns no quick fixes for files without a recognized type", async () => {
            const { features, collection, path } = await setUp();

            expect(
                await features.getCodeActions({
                    uri: "file:///missing.bru",
                    filePath: path("missing.bru"),
                    collection,
                    fileContent: requestContent,
                    diagnostics: [
                        createSequencePrefixDiagnostic(CollectionFormat.Bru),
                    ],
                }),
            ).toEqual([]);
        });
    });

    describe("getEditsOnWillSave", () => {
        const modifiedContent = requestContent.replace(
            "http://localhost/a",
            "http://localhost/a?b=1",
        );

        it("syncs the params of request files", async () => {
            const { features, collection, path } = await setUp({
                "request.bru": requestContent,
            });

            const edits = await features.getEditsOnWillSave({
                filePath: path("request.bru"),
                collection,
                content: modifiedContent,
                readLastSavedContent: async () => requestContent,
            });

            expect(edits.length).toBeGreaterThan(0);
        });

        it("returns no edits for files other than request files", async () => {
            const { features, collection, path } = await setUp({
                "app.bru": appContent,
            });

            expect(
                await features.getEditsOnWillSave({
                    filePath: path("app.bru"),
                    collection,
                    content: modifiedContent,
                    readLastSavedContent: async () => requestContent,
                }),
            ).toEqual([]);
        });

        it("returns no edits if the last saved content can't be read", async () => {
            const { features, collection, path } = await setUp({
                "request.bru": requestContent,
            });

            expect(
                await features.getEditsOnWillSave({
                    filePath: path("request.bru"),
                    collection,
                    content: modifiedContent,
                    readLastSavedContent: async () => undefined,
                }),
            ).toEqual([]);
        });
    });

    describe("format", () => {
        const unformattedContent = `meta {
  name: foo
  type: http
  seq: 10
}

get {
  url: http://localhost/a
}

script:pre-request {
  const   a   =  1
}
`;

        it("formats the scripts of files that are stored in the collection", async () => {
            const { features, collection, path } = await setUp({
                "request.bru": unformattedContent,
            });

            const edits = await features.format({
                filePath: path("request.bru"),
                collection,
                document: TextDocument.create(
                    "file:///request.bru",
                    "bru",
                    1,
                    unformattedContent,
                ),
            });

            expect(edits).toHaveLength(1);
        });

        it("returns undefined for files that are not stored in a collection", async () => {
            const { features, path } = await setUp({
                "request.bru": unformattedContent,
            });

            expect(
                await features.format({
                    filePath: path("request.bru"),
                    collection: undefined,
                    document: TextDocument.create(
                        "file:///request.bru",
                        "bru",
                        1,
                        unformattedContent,
                    ),
                }),
            ).toBeUndefined();
        });
    });

    describe("getCompletions and getHover", () => {
        it("return undefined for files that are not part of a collection", async () => {
            const { features, path } = await setUp();
            const request = {
                baseRequest: {
                    filePath: path("request.bru"),
                    documentHelper: new TextDocumentHelper(requestContent),
                    position: new Position(0, 0),
                    token: CancellationToken.None,
                },
                collection: undefined,
            };

            expect(await features.getCompletions(request)).toBeUndefined();
            expect(await features.getHover(request)).toBeUndefined();
        });
    });

    function setUp(
        files?: Record<string, string>,
        settings?: LanguageFeatureSettingsOptions,
    ) {
        return setUpFeatures({ format: CollectionFormat.Bru, files, settings });
    }
});

function misspelledOperatorDiagnostic(): Diagnostic {
    return {
        message: "Unknown operator",
        range: {
            start: { line: 1, character: 0 },
            end: { line: 1, character: 1 },
        },
        code: RelevantWithinAssertBlockDiagnosticCode.MisspelledOperator,
        data: { suggestedOperator: "eq" },
    };
}
