import { afterEach, describe, it, expect } from "@jest/globals";
import { join } from "path";
import {
    BrunoRequestFile,
    CollectionFormat,
    Position,
    TextDocumentHelper,
} from "@global_shared";
import {
    createCollectionWithItems,
    useTemporaryDirectories,
} from "@global_shared/_testingUtils";
import { CancellationToken, Diagnostic } from "vscode-languageserver";
import { TextDocument } from "vscode-languageserver-textdocument";
import { TypedCollectionItemProvider } from "../shared";
import { createLanguageFeatureSettings } from "../shared/_testingUtils/languageFeatureSettingsTestUtils";
import { isSequencePrefixDiagnosticData } from "../shared/diagnostics/sequencePrefix/getSequencePrefixDiagnostic";
import { YamlLanguageFeatures } from "./yamlLanguageFeatures";

describe("YamlLanguageFeatures", () => {
    const createTemporaryDirectory = useTemporaryDirectories();
    const features: YamlLanguageFeatures[] = [];

    afterEach(() => features.splice(0).forEach((f) => f.dispose()));

    const requestContent = `info:
  name: foo
  type: http
  seq: 10
http:
  method: GET
  url: http://localhost/a
`;
    const appContent = `info:
  name: app
  type: app
  seq: 20
`;
    const otherContent = `services:
  web:
    image: nginx
`;

    describe("getDiagnostics", () => {
        it("returns the sequence prefix diagnostics with the source of the other Bruno diagnostics, if prefixing the names with the sequence is enabled", async () => {
            const enabled = await setUp(
                { "request.yml": requestContent },
                { sequencePrefixEnabled: true },
            );
            const disabled = await setUp({ "request.yml": requestContent });

            const withSetting = await enabled.features.getDiagnostics({
                filePath: enabled.path("request.yml"),
                collection: enabled.collection,
                content: requestContent,
            });
            const withoutSetting = await disabled.features.getDiagnostics({
                filePath: disabled.path("request.yml"),
                collection: disabled.collection,
                content: requestContent,
            });

            expect(
                withoutSetting.filter(isSequencePrefixDiagnostic),
            ).toHaveLength(0);
            const sequenceDiagnostics = withSetting.filter(
                isSequencePrefixDiagnostic,
            );
            expect(sequenceDiagnostics).toHaveLength(1);
            expect(sequenceDiagnostics[0].source).toBe("Bruno");
        });

        it("only hints that unrecognized files are not recognized, even if prefixing the names with the sequence is enabled", async () => {
            const { features, collection, path } = await setUp(
                { "other.yml": otherContent },
                { sequencePrefixEnabled: true },
            );

            const diagnostics = await features.getDiagnostics({
                filePath: path("other.yml"),
                collection,
                content: otherContent,
            });

            expect(diagnostics).toHaveLength(1);
            expect(diagnostics[0].message).toContain("not recognized");
        });

        it("returns no diagnostics for files that are not part of a collection", async () => {
            const { features, path } = await setUp({
                "other.yml": otherContent,
            });

            expect(
                await features.getDiagnostics({
                    filePath: path("other.yml"),
                    collection: undefined,
                    content: otherContent,
                }),
            ).toEqual([]);
        });

        it("returns no diagnostics for files of collections in the Bru format", async () => {
            const { features, collection, path } = await setUp(
                { "other.yml": otherContent },
                {},
                CollectionFormat.Bru,
            );

            expect(
                await features.getDiagnostics({
                    filePath: path("other.yml"),
                    collection,
                    content: otherContent,
                }),
            ).toEqual([]);
        });

        it("does not hint that the collection settings file is not recognized", async () => {
            const { features, collection, path } = await setUp({
                "opencollection.yml": "opencollection: 1.0.0\n",
            });

            expect(
                await features.getDiagnostics({
                    filePath: path("opencollection.yml"),
                    collection,
                    content: "opencollection: 1.0.0\n",
                }),
            ).not.toContainEqual(
                expect.objectContaining({
                    message: expect.stringContaining("not recognized"),
                }),
            );
        });
    });

    describe("getCodeActions", () => {
        it("returns the sequence prefix quick fixes for request files", async () => {
            const { features, collection, path } = await setUp({
                "request.yml": requestContent,
            });

            const actions = await features.getCodeActions({
                uri: "file:///request.yml",
                filePath: path("request.yml"),
                collection,
                fileContent: requestContent,
                diagnostics: [sequencePrefixDiagnostic()],
            });

            expect(actions.map(({ title }) => title)).toEqual([
                "Rename to 'new-name.yml' to match the sequence",
            ]);
        });

        it("returns the sequence prefix quick fixes for app files", async () => {
            const { features, collection, path } = await setUp({
                "app.yml": appContent,
            });

            const actions = await features.getCodeActions({
                uri: "file:///app.yml",
                filePath: path("app.yml"),
                collection,
                fileContent: appContent,
                diagnostics: [sequencePrefixDiagnostic()],
            });

            expect(actions).toHaveLength(1);
        });

        it("returns no quick fixes for unrecognized files", async () => {
            const { features, collection, path } = await setUp({
                "other.yml": otherContent,
            });

            expect(
                await features.getCodeActions({
                    uri: "file:///other.yml",
                    filePath: path("other.yml"),
                    collection,
                    fileContent: otherContent,
                    diagnostics: [sequencePrefixDiagnostic()],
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
                "request.yml": requestContent,
            });

            const edits = await features.getEditsOnWillSave({
                filePath: path("request.yml"),
                collection,
                content: modifiedContent,
                readLastSavedContent: async () => requestContent,
            });

            expect(edits.length).toBeGreaterThan(0);
        });

        it("returns no edits for app files", async () => {
            const { features, collection, path } = await setUp({
                "app.yml": appContent,
            });

            expect(
                await features.getEditsOnWillSave({
                    filePath: path("app.yml"),
                    collection,
                    content: appContent + "  extra: true\n",
                    readLastSavedContent: async () => appContent,
                }),
            ).toEqual([]);
        });

        it("uses the editor content to tell app files and request files apart", async () => {
            // The file on disk (and therefore the cache) is seen as a request file.
            const { features, collection, path } = await setUp({
                "request.yml": requestContent,
            });

            const edits = await features.getEditsOnWillSave({
                filePath: path("request.yml"),
                collection,
                content: appContent,
                readLastSavedContent: async () => requestContent,
            });

            expect(edits).toEqual([]);
        });

        it("returns no edits if the last saved content can't be read", async () => {
            const { features, collection, path } = await setUp({
                "request.yml": requestContent,
            });

            expect(
                await features.getEditsOnWillSave({
                    filePath: path("request.yml"),
                    collection,
                    content: modifiedContent,
                    readLastSavedContent: async () => undefined,
                }),
            ).toEqual([]);
        });
    });

    describe("format", () => {
        const unformattedContent = `info:
    name:   foo
    type: http
http:
    method: GET
    url: http://localhost/a
`;

        it("formats files that are stored in the collection", async () => {
            const { features, collection, path } = await setUp({
                "request.yml": unformattedContent,
            });

            const edits = await features.format({
                filePath: path("request.yml"),
                collection,
                document: TextDocument.create(
                    "file:///request.yml",
                    "yaml",
                    1,
                    unformattedContent,
                ),
            });

            expect(edits).toHaveLength(1);
        });

        it("returns undefined for files that are not stored in a collection", async () => {
            const { features, path } = await setUp({
                "request.yml": unformattedContent,
            });

            expect(
                await features.format({
                    filePath: path("request.yml"),
                    collection: undefined,
                    document: TextDocument.create(
                        "file:///request.yml",
                        "yaml",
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
                    filePath: path("request.yml"),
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

    /** Creates a collection in a temporary directory, which has the given files on disk and in the collection. */
    async function setUp(
        files: Record<string, string> = {},
        settings?: Parameters<typeof createLanguageFeatureSettings>[0],
        format = CollectionFormat.Yaml,
    ) {
        const rootDirectory = await createTemporaryDirectory(files);
        const path = (name: string) => join(rootDirectory, name);
        const { collection, itemProvider } =
            createCollectionWithItems<TypedCollectionItemProvider>(
                Object.keys(files).map(
                    (name) => new BrunoRequestFile(path(name)),
                ),
                format,
                [],
                rootDirectory,
            );
        const yamlFeatures = new YamlLanguageFeatures(
            itemProvider,
            createLanguageFeatureSettings(settings),
        );
        features.push(yamlFeatures);

        return { features: yamlFeatures, collection, path };
    }
});

function isSequencePrefixDiagnostic({ data }: Diagnostic) {
    return isSequencePrefixDiagnosticData(data);
}

function sequencePrefixDiagnostic(): Diagnostic {
    return {
        message: "The name does not match the sequence",
        range: {
            start: { line: 1, character: 0 },
            end: { line: 1, character: 1 },
        },
        data: {
            kind: "renameToMatchSequence",
            sourcePath: "/collection/old-name.yml",
            targetPath: "/collection/new-name.yml",
            isFile: true,
        },
    };
}
