import {
    createConnection,
    TextDocuments,
    ProposedFeatures,
    TextDocumentSyncKind,
    InitializeResult,
    CancellationToken,
    CodeActionKind,
    DocumentSymbolRequest,
} from "vscode-languageserver/node";

import { TextDocument } from "vscode-languageserver-textdocument";
import { FormattingRegistration } from "./shared/formattingRegistration";
import { registerCompletionProviders } from "./shared/completionRegistration";
import {
    getDefaultLogger,
    HelpersProvider,
    LanguageFeatureBaseRequest,
    TypedCollection,
} from "./shared";
import { URI } from "vscode-uri";
import {
    getConfiguredEnvironmentNameAsync,
    Position,
    TextDocumentHelper,
    getFileExtensionForFormat,
    CollectionFormat,
    CollectionModelMethod,
    CollectionModelSyncPathsParams,
} from "@global_shared";
import { Disposable } from "vscode-languageserver/node";
import { handleDocumentSymbolRequest } from "./bruFiles/documentSymbols/handleDocumentSymbolRequest";
import { extname } from "path";
import { readFile } from "fs/promises";
import { BruLanguageFeatures } from "./bruFiles/bruLanguageFeatures";
import { YamlLanguageFeatures } from "./yamlFiles/yamlLanguageFeatures";
import { JsLanguageFeatures } from "./jsFiles/jsLanguageFeatures";
import {
    FileTypeLanguageFeatures,
    LanguageFeatureSettings,
} from "./shared/languageFeatures/fileTypeLanguageFeatures";
import { shouldRefreshDiagnosticsAfterCacheUpdate } from "./shared/shouldRefreshDiagnosticsAfterCacheUpdate";
import { CollectionModelPublisher } from "./shared/collectionModelPublisher";

let helpersProvider: HelpersProvider | undefined = undefined;
let languageFeatures: LanguageFeaturesByFileType | undefined = undefined;
let formattingRegistration: FormattingRegistration;
const disposables: Disposable[] = [];

interface LanguageFeaturesByFileType {
    bru: FileTypeLanguageFeatures;
    yaml: FileTypeLanguageFeatures;
    js: FileTypeLanguageFeatures;
}

// Create a connection for the server, using Node's IPC as a transport.
// Also include all preview / proposed LSP features.
const connection = createConnection(ProposedFeatures.all);

// Create a simple text document manager.
const documents: TextDocuments<TextDocument> = new TextDocuments(TextDocument);

// The requests of the client can arrive before the server has been initialized, so they wait for the publisher.
let resolveCollectionModelPublisher: (
    publisher: CollectionModelPublisher,
) => void;
const collectionModelPublisher = new Promise<CollectionModelPublisher>(
    (resolve) => (resolveCollectionModelPublisher = resolve),
);

disposables.push(
    connection.onRequest(CollectionModelMethod.EnsureLoaded, async () =>
        (await collectionModelPublisher).ensureLoaded(),
    ),
    connection.onRequest(CollectionModelMethod.Refresh, async () =>
        (await collectionModelPublisher).refresh(),
    ),
    connection.onRequest(
        CollectionModelMethod.SyncPaths,
        async (params: CollectionModelSyncPathsParams) =>
            (await collectionModelPublisher).syncPaths(params),
    ),
);

disposables.push(
    connection.onInitialize(async () => {
        const result: InitializeResult = {
            capabilities: {
                workspace: { workspaceFolders: { supported: true } },
                textDocumentSync: {
                    change: TextDocumentSyncKind.Full,
                    willSaveWaitUntil: true,
                    willSave: true,
                    openClose: true,
                    save: true,
                },
                // Formatting, completions and document symbols are registered dynamically in onInitialized.
                diagnosticProvider: {
                    interFileDependencies: true,
                    workspaceDiagnostics: false,
                },
                hoverProvider: true,
                codeActionProvider: {
                    codeActionKinds: [CodeActionKind.QuickFix],
                },
            },
        };
        return result;
    }),
);

disposables.push(
    connection.onInitialized(async () => {
        formattingRegistration = new FormattingRegistration(connection);
        disposables.push(formattingRegistration);
        void formattingRegistration.registerForBruFiles();
        void registerCompletionProviders(connection);
        void connection.client
            .register(DocumentSymbolRequest.type, {
                documentSelector: [{ scheme: "file", language: "bru" }],
            })
            .catch((error) => {
                connection.console.error(
                    `Failed to register the document symbol provider for Bru files: ${error}`,
                );
            });

        const workspaceFolders = await getWorkspaceFolders();
        helpersProvider = new HelpersProvider(
            workspaceFolders,
            loadCacheWithProgress,
            (conflicts) =>
                void connection.sendNotification(
                    CollectionModelMethod.ConflictingRoots,
                    conflicts,
                ),
        );
        disposables.push(helpersProvider);

        const itemProvider = helpersProvider.getItemProvider();

        languageFeatures = {
            bru: new BruLanguageFeatures(itemProvider, languageFeatureSettings),
            yaml: new YamlLanguageFeatures(
                itemProvider,
                languageFeatureSettings,
            ),
            js: new JsLanguageFeatures(itemProvider, languageFeatureSettings),
        };
        disposables.push(
            languageFeatures.bru,
            languageFeatures.yaml,
            languageFeatures.js,
        );

        const updateFormattingRegistration = () =>
            formattingRegistration.update(
                itemProvider
                    .getRegisteredCollections()
                    .filter(
                        (collection) =>
                            collection.getFormat() == CollectionFormat.Yaml,
                    )
                    .map((collection) => collection.getRootDirectory()),
            );

        itemProvider.subscribeToInitialCacheLoad(() => {
            updateFormattingRegistration();
            connection.languages.diagnostics.refresh();
        });

        itemProvider.subscribeToUpdates((changes) => {
            updateFormattingRegistration();

            if (shouldRefreshDiagnosticsAfterCacheUpdate(changes)) {
                connection.languages.diagnostics.refresh();
            }
        });

        const publisher = new CollectionModelPublisher(itemProvider, {
            publishChanges: (params) =>
                void connection.sendNotification(
                    CollectionModelMethod.DidChange,
                    params,
                ),
            onRefreshed: () => {
                updateFormattingRegistration();
                connection.languages.diagnostics.refresh();
            },
        });
        disposables.push(publisher);
        resolveCollectionModelPublisher(publisher);

        documents
            .all()
            .forEach(({ uri }) => void loadCacheInBackground(getFilePath(uri)));
    }),
);

disposables.push(
    connection.onDidChangeConfiguration(() => {
        // Needed for showing or hiding the diagnostics for names that do not match the sequence.
        connection.languages.diagnostics.refresh();
    }),
);

disposables.push(
    documents.onDidOpen(
        ({ document: { uri } }) => void loadCacheInBackground(getFilePath(uri)),
    ),
);

disposables.push(
    connection.onDocumentFormatting(async ({ textDocument: { uri } }) => {
        const filePath = getFilePath(uri);
        const features = getLanguageFeatures(filePath);
        const document = documents.get(uri);

        if (!features || !document) {
            return undefined;
        }

        await ensureCacheIsLoaded(filePath);

        return features.format({
            filePath,
            collection: getCollection(filePath),
            document,
        });
    }),
);

disposables.push(
    connection.onCompletion(
        async ({ textDocument: { uri }, position }, token) => {
            const filePath = getFilePath(uri);
            const features = getLanguageFeatures(filePath);

            if (!features) {
                return undefined;
            }

            await ensureCacheIsLoaded(filePath);

            const baseRequest = mapToBaseLanguageRequest(
                uri,
                filePath,
                position,
                token,
            );

            return baseRequest
                ? features.getCompletions({
                      baseRequest,
                      collection: getCollection(filePath),
                  })
                : undefined;
        },
    ),
);

disposables.push(
    connection.languages.diagnostics.on(async ({ textDocument: { uri } }) => {
        const filePath = getFilePath(uri);
        const features = getLanguageFeatures(filePath);
        const document = documents.get(uri);

        if (!features || !document) {
            return { kind: "full" as const, items: [] };
        }

        await ensureCacheIsLoaded(filePath);

        return {
            kind: "full" as const,
            items: await features.getDiagnostics({
                filePath,
                collection: getCollection(filePath),
                content: document.getText(),
            }),
        };
    }),
);

connection.onHover(async ({ textDocument: { uri }, position }, token) => {
    const filePath = getFilePath(uri);
    const features = getLanguageFeatures(filePath);

    if (!features) {
        return undefined;
    }

    await ensureCacheIsLoaded(filePath);

    const baseRequest = mapToBaseLanguageRequest(
        uri,
        filePath,
        position,
        token,
    );

    return baseRequest
        ? features.getHover({
              baseRequest,
              collection: getCollection(filePath),
          })
        : undefined;
});

disposables.push(
    connection.onDocumentSymbol(async ({ textDocument: { uri } }) => {
        const filePath = getFilePath(uri);
        if (
            extname(filePath) != getFileExtensionForFormat(CollectionFormat.Bru)
        ) {
            return [];
        }

        await ensureCacheIsLoaded(filePath);
        const document = documents.get(uri);
        const collection = getCollection(filePath);

        return document && collection
            ? handleDocumentSymbolRequest(
                  new TextDocumentHelper(document.getText()),
                  filePath,
                  collection,
              )
            : [];
    }),
);

documents.onWillSaveWaitUntil(async ({ document }) => {
    const filePath = getFilePath(document.uri);
    const features = getLanguageFeatures(filePath);

    if (!features) {
        return [];
    }

    await ensureCacheIsLoaded(filePath);

    return features.getEditsOnWillSave({
        filePath,
        collection: getCollection(filePath),
        content: document.getText(),
        // The file on disk still has the content of the last save.
        readLastSavedContent: () =>
            readFile(filePath, "utf-8").catch(() => undefined),
    });
});

connection.onCodeAction(async ({ textDocument: { uri }, context }) => {
    const filePath = getFilePath(uri);
    const features = getLanguageFeatures(filePath);
    const document = documents.get(uri);

    if (!features || !document) {
        return [];
    }

    await ensureCacheIsLoaded(filePath);

    return features.getCodeActions({
        uri,
        filePath,
        collection: getCollection(filePath),
        fileContent: document.getText(),
        diagnostics: context.diagnostics,
    });
});

connection.onExit(() => {
    // The library terminates the process right after this handler.
    disposeResources();
    connection.dispose();
});

connection.onShutdown(() => {
    // The connection must not be disposed here, since the client only sends the exit notification after receiving the
    // response to the shutdown request. Otherwise, the server process is killed by the client after a timeout.
    disposeResources();
});

// Make the text document manager listen on the connection
// for open, change and close text document events
disposables.push(documents.listen(connection));

// Listen on the connection
connection.listen();

/**
 * The server-side cache is only loaded when it is first needed (e.g. when a relevant document gets opened).
 * Until the language server has been initialized, this resolves immediately without loading anything.
 */
async function ensureCacheIsLoaded(filePath: string) {
    const itemProvider = helpersProvider?.getItemProvider();

    if (itemProvider?.isFileRelevantForCollections(filePath)) {
        await itemProvider.ensureCacheIsLoaded();
    }
}

async function loadCacheInBackground(filePath: string) {
    try {
        await ensureCacheIsLoaded(filePath);
    } catch (e) {
        getDefaultLogger().error(
            `Loading the server-side cache failed: ${e instanceof Error ? e.message : String(e)}`,
        );
    }
}

async function loadCacheWithProgress(load: () => Promise<void>) {
    const reporter = await connection.window.createWorkDoneProgress();

    reporter.begin("Refreshing bru-as-code server-side cache...");
    try {
        await load();
    } finally {
        reporter.done();
    }
}

function getFilePath(uri: string) {
    return URI.parse(uri).fsPath;
}

async function getWorkspaceFolders() {
    return (
        (await connection.workspace.getWorkspaceFolders())?.map(
            ({ uri }) => URI.parse(uri).fsPath,
        ) ?? []
    );
}

/** Can be called multiple times, since the exit notification usually follows the shutdown request. */
function disposeResources() {
    disposables.splice(0).forEach((d) => d.dispose());
}

function mapToBaseLanguageRequest(
    uri: string,
    filePath: string,
    { line, character }: { line: number; character: number },
    token: CancellationToken,
): LanguageFeatureBaseRequest | undefined {
    const document = documents.get(uri);

    return document
        ? {
              filePath,
              documentHelper: new TextDocumentHelper(document.getText()),
              position: new Position(line, character),
              token,
          }
        : undefined;
}

function getCollection(filePath: string) {
    return helpersProvider
        ?.getItemProvider()
        .getAncestorCollectionForPath(filePath);
}

/** Returns `undefined` for files that no language feature is implemented for, and as long as the server is not initialized. */
function getLanguageFeatures(filePath: string) {
    // The file type is already limited by the document selectors defined in the language client.
    switch (extname(filePath)) {
        case getFileExtensionForFormat(CollectionFormat.Bru):
            return languageFeatures?.bru;
        case getFileExtensionForFormat(CollectionFormat.Yaml):
            return languageFeatures?.yaml;
        case ".js":
            return languageFeatures?.js;
        default:
            return undefined;
    }
}

function getConfiguredTestEnvironment(collection: TypedCollection) {
    return getConfiguredEnvironmentNameAsync(
        collection.getRootDirectory(),
        (sectionKey: string) =>
            connection.workspace.getConfiguration(sectionKey),
    );
}

const languageFeatureSettings: LanguageFeatureSettings = {
    getConfiguredTestEnvironment,
    isPrefixingNamesWithSequenceEnabled: async () =>
        (await connection.workspace.getConfiguration(
            "bru-as-code.prefixNamesWithSequence",
        )) === true,
};
