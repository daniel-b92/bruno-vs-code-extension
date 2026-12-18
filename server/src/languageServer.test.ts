import { afterEach, describe, expect, it, jest } from "@jest/globals";
import { PassThrough } from "stream";
import {
    CodeActionRequest,
    CompletionRequest,
    ConfigurationRequest,
    createConnection,
    createProtocolConnection,
    Diagnostic,
    DiagnosticRefreshRequest,
    DidOpenTextDocumentNotification,
    DocumentDiagnosticRequest,
    DocumentFormattingRequest,
    DocumentSymbolRequest,
    HoverRequest,
    InitializedNotification,
    InitializeRequest,
    ProposedFeatures,
    ProtocolConnection,
    RegistrationRequest,
    ShutdownRequest,
    StreamMessageReader,
    StreamMessageWriter,
    TextDocumentSaveReason,
    TextDocuments,
    TextEdit,
    WillSaveTextDocumentWaitUntilRequest,
    WorkDoneProgressCreateRequest,
    WorkspaceFoldersRequest,
} from "vscode-languageserver/node";
import { TextDocument } from "vscode-languageserver-textdocument";
import { URI } from "vscode-uri";
import { CollectionFormat } from "@global_shared";
import {
    absolutePath,
    createItemProviderStub,
    waitUntil,
} from "@global_shared/_testingUtils";
import { startLanguageServer } from "./languageServer";
import { TypedCollectionItemProvider } from "./shared";
import { FileTypeLanguageFeatures } from "./shared/languageFeatures/fileTypeLanguageFeatures";

type FileType = "bru" | "yaml" | "js";

const collectionRoot = absolutePath("workspace", "collection");

const files = {
    bru: { path: "request.bru", languageId: "bru" },
    yaml: { path: "request.yml", languageId: "yaml" },
    js: { path: "script.js", languageId: "javascript" },
    other: { path: "notes.txt", languageId: "plaintext" },
};

type FileKey = keyof typeof files;

/** Each request type with the method that handles it, the marker of the implementation in its result and the result for a file without implementation. */
const requestTypes: {
    name: string;
    method: keyof Omit<FileTypeLanguageFeatures, "dispose">;
    send: (client: ProtocolConnection, uri: string) => Promise<unknown>;
    getMarker: (result: unknown) => unknown;
    resultWithoutImplementation: unknown;
}[] = [
    {
        name: "completion",
        method: "getCompletions",
        send: (client, uri) =>
            client.sendRequest(CompletionRequest.type, {
                textDocument: { uri },
                position: { line: 0, character: 0 },
            }),
        getMarker: (result) => (result as [{ label: string }])[0].label,
        resultWithoutImplementation: null,
    },
    {
        name: "hover",
        method: "getHover",
        send: (client, uri) =>
            client.sendRequest(HoverRequest.type, {
                textDocument: { uri },
                position: { line: 0, character: 0 },
            }),
        getMarker: (result) => (result as { contents: string }).contents,
        resultWithoutImplementation: null,
    },
    {
        name: "diagnostics",
        method: "getDiagnostics",
        send: (client, uri) =>
            client.sendRequest(DocumentDiagnosticRequest.type, {
                textDocument: { uri },
            }),
        getMarker: (result) =>
            (result as { items: Diagnostic[] }).items[0].message,
        resultWithoutImplementation: { kind: "full", items: [] },
    },
    {
        name: "formatting",
        method: "format",
        send: (client, uri) =>
            client.sendRequest(DocumentFormattingRequest.type, {
                textDocument: { uri },
                options: { tabSize: 4, insertSpaces: true },
            }),
        getMarker: (result) => (result as TextEdit[])[0].newText,
        resultWithoutImplementation: null,
    },
    {
        name: "code actions",
        method: "getCodeActions",
        send: (client, uri) =>
            client.sendRequest(CodeActionRequest.type, {
                textDocument: { uri },
                range: zeroRange,
                context: { diagnostics: [] },
            }),
        getMarker: (result) => (result as [{ title: string }])[0].title,
        resultWithoutImplementation: [],
    },
    {
        name: "will save",
        method: "getEditsOnWillSave",
        send: (client, uri) =>
            client.sendRequest(WillSaveTextDocumentWaitUntilRequest.type, {
                textDocument: { uri },
                reason: TextDocumentSaveReason.Manual,
            }),
        getMarker: (result) => (result as TextEdit[])[0].newText,
        resultWithoutImplementation: [],
    },
];

const zeroRange = {
    start: { line: 0, character: 0 },
    end: { line: 0, character: 0 },
};

describe("language server routing", () => {
    const cleanups: (() => void)[] = [];

    afterEach(() => {
        cleanups.splice(0).forEach((cleanup) => cleanup());
    });

    describe.each(requestTypes)(
        "$name request",
        ({ method, send, getMarker, resultWithoutImplementation }) => {
            it.each(["bru", "yaml", "js"] as FileType[])(
                "reaches only the implementation for %s files",
                async (fileType) => {
                    const { client, features, openDocument } =
                        await startInitializedServer();
                    const uri = await openDocument(fileType);

                    const result = await send(client, uri);

                    expect(getMarker(result)).toBe(fileType);
                    for (const type of ["bru", "yaml", "js"] as FileType[]) {
                        expect(features[type][method]).toHaveBeenCalledTimes(
                            type == fileType ? 1 : 0,
                        );
                    }
                },
            );

            it("returns the empty result for other files", async () => {
                const { client, features, openDocument } =
                    await startInitializedServer();
                const uri = await openDocument("other");

                const result = await send(client, uri);

                expect(result).toEqual(resultWithoutImplementation);
                for (const type of ["bru", "yaml", "js"] as FileType[]) {
                    expect(features[type][method]).not.toHaveBeenCalled();
                }
            });

            it("loads the cache before calling the implementation", async () => {
                const { client, features, itemProvider, openDocument } =
                    await startInitializedServer();
                const uri = await openDocument("bru");
                const cacheLoad = createDeferred();
                itemProvider.ensureCacheIsLoaded.mockReturnValue(
                    cacheLoad.promise,
                );

                const response = send(client, uri);
                // Gives the server the chance to (wrongly) call the implementation before the cache is loaded.
                await waitUntil(
                    () =>
                        itemProvider.ensureCacheIsLoaded.mock.calls.length > 0,
                );
                await new Promise((resolve) => setTimeout(resolve, 50));
                expect(features.bru[method]).not.toHaveBeenCalled();

                cacheLoad.resolve();

                expect(getMarker(await response)).toBe("bru");
            });

            it("returns the empty result before the server was initialized", async () => {
                const { client, features, openDocument } =
                    await startServerWithoutInitializedNotification();
                const uri = await openDocument("bru");

                const result = await send(client, uri);

                expect(result).toEqual(resultWithoutImplementation);
                expect(features.bru[method]).not.toHaveBeenCalled();
            });
        },
    );

    it("passes the request data to the implementation", async () => {
        const { client, features, openDocument } =
            await startInitializedServer();
        const uri = await openDocument("bru", "meta {}");

        await client.sendRequest(HoverRequest.type, {
            textDocument: { uri },
            position: { line: 0, character: 3 },
        });

        expect(features.bru.getHover).toHaveBeenCalledWith({
            baseRequest: expect.objectContaining({
                filePath: URI.parse(uri).fsPath,
                position: expect.objectContaining({ line: 0, character: 3 }),
            }),
            collection: expect.objectContaining({
                getRootDirectory: expect.any(Function),
            }),
        });
    });

    it("returns document symbols only for Bru files", async () => {
        const { client, openDocument } = await startInitializedServer();
        const uri = await openDocument("yaml");

        const result = await client.sendRequest(DocumentSymbolRequest.type, {
            textDocument: { uri },
        });

        expect(result).toEqual([]);
    });

    it("disposes the resources on shutdown", async () => {
        const { client, features, itemProvider, helpersProvider } =
            await startInitializedServer();

        await client.sendRequest(ShutdownRequest.type);

        expect(helpersProvider.dispose).toHaveBeenCalledTimes(1);
        expect(itemProvider.dispose).not.toHaveBeenCalled();
        for (const type of ["bru", "yaml", "js"] as FileType[]) {
            expect(features[type].dispose).toHaveBeenCalledTimes(1);
        }
    });

    it("disposes the resources only once when the returned disposable is disposed after the shutdown", async () => {
        const { client, features, disposeServer } =
            await startInitializedServer();

        await client.sendRequest(ShutdownRequest.type);
        disposeServer();

        expect(features.bru.dispose).toHaveBeenCalledTimes(1);
    });

    async function startInitializedServer() {
        const server = await startServerWithoutInitializedNotification();
        const { client, helpersProvider } = server;

        await client.sendNotification(InitializedNotification.type, {});
        await waitUntil(
            () => helpersProvider.getItemProvider.mock.calls.length > 0,
            3000,
            20,
            "the server has created the item provider",
        );
        // The remaining steps of the initialization (e.g. the subscriptions) run right after that.
        await waitUntil(
            () => server.itemProvider.subscribeToUpdates.mock.calls.length > 0,
            3000,
            20,
            "the server has subscribed to the item provider",
        );

        return server;
    }

    async function startServerWithoutInitializedNotification() {
        const clientToServer = new PassThrough();
        const serverToClient = new PassThrough();
        // With streams as arguments, the library terminates the process when they end.
        const serverConnection = createConnection(
            ProposedFeatures.all,
            new StreamMessageReader(clientToServer),
            new StreamMessageWriter(serverToClient),
        );
        const client = createProtocolConnection(serverToClient, clientToServer);
        const documents = new TextDocuments(TextDocument);
        const itemProvider = createItemProviderMock();
        const helpersProvider = {
            getItemProvider: jest.fn(() => itemProvider),
            dispose: jest.fn(),
        };
        const features = {
            bru: createFeaturesMock("bru"),
            yaml: createFeaturesMock("yaml"),
            js: createFeaturesMock("js"),
        };

        const disposeServer = startLanguageServer(serverConnection, documents, {
            createHelpersProvider: () => helpersProvider,
            createLanguageFeatures: () => features,
        }).dispose;
        serverConnection.listen();
        registerClientHandlers(client);
        client.listen();
        cleanups.push(() => {
            disposeServer();
            client.dispose();
            serverConnection.dispose();
            clientToServer.destroy();
            serverToClient.destroy();
        });

        await client.sendRequest(InitializeRequest.type, {
            processId: null,
            rootUri: null,
            capabilities: {
                workspace: {
                    workspaceFolders: true,
                    configuration: true,
                    diagnostics: { refreshSupport: true },
                },
                window: { workDoneProgress: true },
            },
        });

        return {
            client,
            features,
            itemProvider,
            helpersProvider,
            disposeServer,
            openDocument: async (key: FileKey, text = "") => {
                const { path, languageId } = files[key];
                const uri = URI.file(
                    absolutePath("workspace", "collection", path),
                ).toString();

                await client.sendNotification(
                    DidOpenTextDocumentNotification.type,
                    {
                        textDocument: { uri, languageId, version: 1, text },
                    },
                );

                return uri;
            },
        };
    }
});

/** Answers the requests that the server sends to the client. */
function registerClientHandlers(client: ProtocolConnection) {
    client.onRequest(WorkspaceFoldersRequest.type, () => [
        {
            uri: URI.file(absolutePath("workspace")).toString(),
            name: "workspace",
        },
    ]);
    client.onRequest(ConfigurationRequest.type, ({ items }) =>
        items.map(() => null),
    );
    client.onRequest(RegistrationRequest.type, () => undefined);
    client.onRequest(WorkDoneProgressCreateRequest.type, () => undefined);
    client.onRequest(DiagnosticRefreshRequest.type, () => undefined);
    client.onUnhandledNotification(() => undefined);
}

function createItemProviderMock() {
    const stub = createItemProviderStub<TypedCollectionItemProvider>(
        collectionRoot,
        CollectionFormat.Bru,
    );
    const notificationContext = { done: jest.fn() };

    return Object.assign(stub, {
        isFileRelevantForCollections: jest.fn(() => true),
        ensureCacheIsLoaded: jest.fn<() => Promise<void>>(() =>
            Promise.resolve(),
        ),
        subscribeToInitialCacheLoad: jest.fn(),
        subscribeToUpdates: jest.fn(),
        subscribeToUpdatesWithOwnContext: jest.fn(() => notificationContext),
        subscribeToAdditionalContextRootChanges: jest.fn(),
        dispose: jest.fn(),
    });
}

/** Every method returns the name of the file type, so that the tests can see which implementation handled a request. */
function createFeaturesMock(name: FileType) {
    const range = zeroRange;

    return {
        getDiagnostics: jest.fn<FileTypeLanguageFeatures["getDiagnostics"]>(
            async () => [{ message: name, range }],
        ),
        getCompletions: jest.fn<FileTypeLanguageFeatures["getCompletions"]>(
            async () => [{ label: name }],
        ),
        getHover: jest.fn<FileTypeLanguageFeatures["getHover"]>(async () => ({
            contents: name,
        })),
        getCodeActions: jest.fn<FileTypeLanguageFeatures["getCodeActions"]>(
            async () => [{ title: name }],
        ),
        format: jest.fn<FileTypeLanguageFeatures["format"]>(async () => [
            TextEdit.insert({ line: 0, character: 0 }, name),
        ]),
        getEditsOnWillSave: jest.fn<
            FileTypeLanguageFeatures["getEditsOnWillSave"]
        >(async () => [TextEdit.insert({ line: 0, character: 0 }, name)]),
        dispose: jest.fn(),
    };
}

function createDeferred() {
    let resolve!: () => void;
    const promise = new Promise<void>((res) => (resolve = res));

    return { promise, resolve };
}
