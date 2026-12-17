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
import { getHandlerForFormatting } from "./bruFiles/formatting/getHandlerForFormatting";
import { getHandlerForYamlFormatting } from "./yamlFiles/formatting/getHandlerForYamlFormatting";
import { FormattingRegistration } from "./shared/formattingRegistration";
import { registerCompletionProviders } from "./shared/completionRegistration";
import {
    getDefaultLogger,
    HelpersProvider,
    LanguageFeatureBaseRequest,
    LanguageRequestWithTestEnvironmentInfo,
    TypedCollection,
    TypedCollectionItemProvider,
} from "./shared";
import { URI } from "vscode-uri";
import { runUpdatesOnWillSave as runUpdatesOnWillSaveForBruFile } from "./bruFiles/autoUpdates/runUpdatesOnWillSave";
import { runUpdatesOnWillSave as runUpdatesOnWillSaveForYamlFile } from "./yamlFiles/autoUpdates/runUpdatesOnWillSave";
import { handleCodeActionRequest as handleCodeActionRequestForYamlFile } from "./yamlFiles/quickFixes/handleCodeActionRequest";
import { handleCodeActionRequest as handleCodeActionRequestForBruFile } from "./bruFiles/quickFixes/handleCodeActionRequest";
import {
    getConfiguredEnvironmentNameAsync,
    getItemType,
    NonBrunoSpecificItemType,
    isInEnvironmentsFolderOfCollection,
    doesFileNameMatchFolderSettingsFileName,
    doesFileNameMatchCollectionSettingsFile,
    isBrunoFileType,
    BrunoFileType,
    Position,
    TextDocumentHelper,
    getFileExtensionForFormat,
    CollectionFormat,
    CollectionModelMethod,
    CollectionModelSyncPathsParams,
} from "@global_shared";
import { handleCompletionRequest as handleCompletionRequestForBruFile } from "./bruFiles/completions/handleCompletionRequest";
import { handleCompletionRequest as handleCompletionRequestForYamlFile } from "./yamlFiles/completions/handleCompletionRequest";
import { Disposable } from "vscode-languageserver/node";
import { BrunoLangDiagnosticsProvider } from "./bruFiles/diagnostics/brunoLangDiagnosticsProvider";
import { handleHoverRequest as handleHoverRequestForBruFile } from "./bruFiles/hover/handleHoverRequest";
import { handleDocumentSymbolRequest } from "./bruFiles/documentSymbols/handleDocumentSymbolRequest";
import { handleHoverRequest as handleHoverRequestForYamlFile } from "./yamlFiles/hover/handleHoverRequest";
import { extname } from "path";
import { readFile } from "fs/promises";
import {
    handleCompletionRequest as handleCompletionRequestForJsFile,
    handleCompletionRequestForJsFileInContextRoot,
} from "./jsFiles/completionItems/handleCompletionRequest";
import {
    handleHoverRequest as handleHoverRequestForJsFile,
    handleHoverRequestForJsFileInContextRoot,
} from "./jsFiles/hover/handleHoverRequest";
import { getJsFileInContextRootRequest } from "./jsFiles/shared/getJsFileInContextRootRequest";
import { getYamlFileTypeForEditorContent } from "./yamlFiles/getYamlFileTypeForEditorContent";
import { YamlFormatDiagnosticsProvider } from "./yamlFiles/yamlFormatDiagnosticsProvider";
import { getSequencePrefixDiagnostic } from "./shared/diagnostics/sequencePrefix/getSequencePrefixDiagnostic";
import { getSequencePrefixQuickFixes } from "./shared/diagnostics/sequencePrefix/getSequencePrefixQuickFixes";
import { shouldRefreshDiagnosticsAfterCacheUpdate } from "./shared/shouldRefreshDiagnosticsAfterCacheUpdate";
import { CollectionModelPublisher } from "./shared/collectionModelPublisher";

let helpersProvider: HelpersProvider | undefined = undefined;
let brunoLangDiagnosticsProvider: BrunoLangDiagnosticsProvider;
let yamlDiagnosticsProvider: YamlFormatDiagnosticsProvider;
let formattingRegistration: FormattingRegistration;
const disposables: Disposable[] = [];
enum FileTypeByExtension {
    Bru = ".bru",
    Js = ".js",
    Yml = ".yml",
    Other = "other",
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

        brunoLangDiagnosticsProvider = new BrunoLangDiagnosticsProvider(
            itemProvider,
        );

        disposables.push(brunoLangDiagnosticsProvider);

        yamlDiagnosticsProvider = new YamlFormatDiagnosticsProvider(
            itemProvider,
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
        const { filePath, type } = getFilePathAndType(uri);
        if (
            type != FileTypeByExtension.Bru &&
            type != FileTypeByExtension.Yml
        ) {
            return undefined;
        }

        await ensureCacheIsLoaded(filePath);

        const itemProvider = helpersProvider?.getItemProvider();
        const collection = itemProvider?.getAncestorCollectionForPath(filePath);
        const itemType = collection
            ?.getStoredDataForPath(filePath)
            ?.item.getItemType();

        if (!itemType) {
            return undefined;
        }

        const document = documents.get(uri);
        if (!document) {
            return undefined;
        }

        return type == FileTypeByExtension.Bru
            ? getHandlerForFormatting(document, itemType)
            : getHandlerForYamlFormatting(
                  document,
                  getYamlFileTypeForEditorContent(itemType, document.getText()),
              );
    }),
);

disposables.push(
    connection.onCompletion(
        async ({ textDocument: { uri }, position }, token) => {
            const { filePath, type } = getFilePathAndType(uri);
            await ensureCacheIsLoaded(filePath);

            const baseRequest = mapToBaseLanguageRequest(
                uri,
                { filePathAndType: { filePath, type }, position },
                token,
            );

            const itemProvider = helpersProvider?.getItemProvider();
            const collection =
                itemProvider?.getAncestorCollectionForPath(filePath);

            if (!baseRequest || !itemProvider) {
                return undefined;
            }

            if (!collection) {
                const requestForContextRoot =
                    await getRequestForJsFileInContextRoot(
                        itemProvider,
                        type,
                        baseRequest,
                    );

                return requestForContextRoot
                    ? handleCompletionRequestForJsFileInContextRoot(
                          requestForContextRoot,
                      )
                    : undefined;
            }

            const params: LanguageRequestWithTestEnvironmentInfo = {
                baseRequest,
                itemProvider,
                collection,
                configuredEnvironmentName:
                    await getConfiguredTestEnvironment(collection),
                logger: getDefaultLogger(),
            };

            switch (type) {
                case FileTypeByExtension.Bru:
                    return handleCompletionRequestForBruFile(params);
                case FileTypeByExtension.Yml:
                    return handleCompletionRequestForYamlFile(params);
                case FileTypeByExtension.Js:
                    return handleCompletionRequestForJsFile(params);
            }
        },
    ),
);

disposables.push(
    connection.languages.diagnostics.on(async ({ textDocument: { uri } }) => {
        const { filePath, type } = getFilePathAndType(uri);

        const defaultResponse = { kind: "full" as const, items: [] };
        const document = documents.get(uri);

        if (
            (type != FileTypeByExtension.Bru &&
                type != FileTypeByExtension.Yml) ||
            !document
        ) {
            return defaultResponse;
        }

        await ensureCacheIsLoaded(filePath);

        const content = document.getText();

        const items =
            (type == FileTypeByExtension.Bru
                ? await getDiagnosticsForBruFile(filePath, content)
                : await getDiagnosticsForYamlFile(filePath, content)) ?? [];

        return {
            ...defaultResponse,
            items,
        };
    }),
);

connection.onHover(async ({ textDocument: { uri }, position }, token) => {
    const { filePath, type } = getFilePathAndType(uri);
    await ensureCacheIsLoaded(filePath);

    const baseRequest = mapToBaseLanguageRequest(
        uri,
        { filePathAndType: { filePath, type }, position },
        token,
    );
    const itemProvider = helpersProvider?.getItemProvider();
    const collection = itemProvider?.getAncestorCollectionForPath(filePath);

    if (!baseRequest || !itemProvider) {
        return undefined;
    }

    if (!collection) {
        const requestForContextRoot = await getRequestForJsFileInContextRoot(
            itemProvider,
            type,
            baseRequest,
        );

        return requestForContextRoot
            ? handleHoverRequestForJsFileInContextRoot(requestForContextRoot)
            : undefined;
    }

    const params: LanguageRequestWithTestEnvironmentInfo = {
        baseRequest,
        itemProvider,
        collection,
        configuredEnvironmentName:
            await getConfiguredTestEnvironment(collection),
        logger: getDefaultLogger(),
    };

    switch (type) {
        case FileTypeByExtension.Bru:
            return handleHoverRequestForBruFile(params);
        case FileTypeByExtension.Yml:
            return handleHoverRequestForYamlFile(params);
        case FileTypeByExtension.Js:
            return handleHoverRequestForJsFile(params);
    }
});

disposables.push(
    connection.onDocumentSymbol(async ({ textDocument: { uri } }) => {
        const { filePath, type } = getFilePathAndType(uri);
        if (type != FileTypeByExtension.Bru) {
            return [];
        }

        await ensureCacheIsLoaded(filePath);
        const document = documents.get(uri);
        const collection = helpersProvider
            ?.getItemProvider()
            .getAncestorCollectionForPath(filePath);

        return document && collection
            ? handleDocumentSymbolRequest(
                  new TextDocumentHelper(document.getText()),
                  filePath,
                  collection,
              )
            : [];
    }),
);

async function getRequestForJsFileInContextRoot(
    itemProvider: TypedCollectionItemProvider,
    type: FileTypeByExtension | undefined,
    baseRequest: LanguageFeatureBaseRequest,
) {
    return type == FileTypeByExtension.Js
        ? getJsFileInContextRootRequest(
              itemProvider,
              baseRequest,
              getConfiguredTestEnvironment,
          )
        : undefined;
}

documents.onWillSaveWaitUntil(async ({ document }) => {
    const { filePath, type } = getFilePathAndType(document.uri);

    if (type != FileTypeByExtension.Bru && type != FileTypeByExtension.Yml) {
        return [];
    }

    await ensureCacheIsLoaded(filePath);
    const itemProvider = helpersProvider?.getItemProvider();

    if (!itemProvider) {
        return [];
    }

    // Only request files can have query params and path params.
    if (
        (await getFileTypeForEditorContent(
            itemProvider,
            filePath,
            type,
            document.getText(),
        )) != BrunoFileType.RequestFile
    ) {
        return [];
    }

    // The file on disk still has the content of the last save.
    const lastSavedContent = await readFile(filePath, "utf-8").catch(
        () => undefined,
    );

    if (lastSavedContent === undefined) {
        return [];
    }

    return type == FileTypeByExtension.Bru
        ? runUpdatesOnWillSaveForBruFile(lastSavedContent, document.getText())
        : runUpdatesOnWillSaveForYamlFile(lastSavedContent, document.getText());
});

connection.onCodeAction(async ({ textDocument: { uri }, context }) => {
    const { filePath, type } = getFilePathAndType(uri);
    const document = documents.get(uri);

    if (
        (type != FileTypeByExtension.Bru && type != FileTypeByExtension.Yml) ||
        !document
    ) {
        return [];
    }

    await ensureCacheIsLoaded(filePath);
    const itemProvider = helpersProvider?.getItemProvider();

    if (!itemProvider) {
        return [];
    }

    const fileType = await getFileTypeForEditorContent(
        itemProvider,
        filePath,
        type,
        document.getText(),
    );
    if (
        fileType == undefined ||
        fileType == NonBrunoSpecificItemType.OtherFileType
    ) {
        return [];
    }

    const params = {
        uri,
        fileContent: document.getText(),
        diagnostics: context.diagnostics,
    };

    const sequencePrefixFixes = getSequencePrefixQuickFixes(
        context.diagnostics,
    );

    // The quick fixes for Bru files only exist for query params and path params, which can only be defined in request files.
    if (type == FileTypeByExtension.Bru) {
        return [
            ...sequencePrefixFixes,
            ...(fileType == BrunoFileType.RequestFile
                ? handleCodeActionRequestForBruFile(params)
                : []),
        ];
    }
    return [
        ...sequencePrefixFixes,
        ...handleCodeActionRequestForYamlFile({ ...params, fileType }),
    ];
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

async function getFileTypeForEditorContent(
    itemProvider: TypedCollectionItemProvider,
    filePath: string,
    type: FileTypeByExtension.Bru | FileTypeByExtension.Yml,
    text: string,
) {
    if (type == FileTypeByExtension.Bru) {
        return getBrunoFileTypeIfExists(itemProvider, filePath);
    }

    const cachedType = await getYamlFileTypeIfExists(itemProvider, filePath);

    // The cache can't tell app files and request files apart for Yaml files.
    return cachedType
        ? getYamlFileTypeForEditorContent(cachedType, text)
        : undefined;
}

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
    file: {
        filePathAndType: { filePath: string; type: FileTypeByExtension };
        position: { line: number; character: number };
    },
    token: CancellationToken,
): LanguageFeatureBaseRequest | undefined {
    const {
        filePathAndType: { filePath },
        position: { line, character },
    } = file;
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

function getConfiguredTestEnvironment(collection: TypedCollection) {
    return getConfiguredEnvironmentNameAsync(
        collection.getRootDirectory(),
        (sectionKey: string) =>
            connection.workspace.getConfiguration(sectionKey),
    );
}

async function getDiagnosticsForBruFile(filePath: string, text: string) {
    const brunoFileType = helpersProvider
        ? await getBrunoFileTypeIfExists(
              helpersProvider.getItemProvider(),
              filePath,
          )
        : undefined;

    if (!brunoLangDiagnosticsProvider || !brunoFileType) {
        return undefined;
    }

    return [
        ...brunoLangDiagnosticsProvider.getDiagnosticsForBruFile(
            filePath,
            text,
            brunoFileType,
        ),
        ...(await getSequencePrefixDiagnostics(filePath, text, brunoFileType)),
    ];
}

async function getDiagnosticsForYamlFile(filePath: string, text: string) {
    const fileType = helpersProvider
        ? await getYamlFileTypeIfExists(
              helpersProvider.getItemProvider(),
              filePath,
          )
        : undefined;

    if (!fileType || !yamlDiagnosticsProvider) {
        // Not a Bruno file within a registered yaml collection (e.g. a CI config).
        return undefined;
    }

    const typeForContent = getYamlFileTypeForEditorContent(fileType, text);

    return [
        ...yamlDiagnosticsProvider.getDiagnosticsForYamlFile(
            filePath,
            text,
            typeForContent,
        ),
        ...(typeForContent == NonBrunoSpecificItemType.OtherFileType
            ? []
            : (
                  await getSequencePrefixDiagnostics(
                      filePath,
                      text,
                      typeForContent,
                  )
              ).map((diagnostic) => ({
                  ...diagnostic,
                  source: "Bruno",
              }))),
    ];
}

/** Only reports names that do not match the sequence if the user has enabled prefixing names with their sequence. */
async function getSequencePrefixDiagnostics(
    filePath: string,
    text: string,
    fileType: BrunoFileType,
) {
    const enabled = await connection.workspace.getConfiguration(
        "bru-as-code.prefixNamesWithSequence",
    );

    if (enabled !== true) {
        return [];
    }

    const diagnostic = getSequencePrefixDiagnostic({
        filePath,
        content: text,
        fileType,
    });

    return diagnostic ? [diagnostic] : [];
}

async function getYamlFileTypeIfExists(
    itemProvider: TypedCollectionItemProvider,
    filePath: string,
) {
    const collection = itemProvider.getAncestorCollectionForPath(filePath);

    if (!collection || collection.getFormat() != CollectionFormat.Yaml) {
        return undefined;
    }

    const itemType = await getItemType(collection, filePath);

    if (itemType && isBrunoFileType(itemType)) {
        return itemType;
    }

    // Includes files that are still being written (e.g. with a missing or invalid `info.type`), so that the user is informed that they are not recognized.
    return itemType == NonBrunoSpecificItemType.OtherFileType &&
        !isInEnvironmentsFolderOfCollection(collection, filePath) &&
        !doesFileNameMatchFolderSettingsFileName(
            filePath,
            CollectionFormat.Yaml,
        ) &&
        !doesFileNameMatchCollectionSettingsFile(
            filePath,
            CollectionFormat.Yaml,
        )
        ? NonBrunoSpecificItemType.OtherFileType
        : undefined;
}

async function getBrunoFileTypeIfExists(
    itemProvider: TypedCollectionItemProvider,
    filePath: string,
) {
    const collection = itemProvider.getAncestorCollectionForPath(filePath);

    if (!collection) {
        return undefined;
    }

    const itemType = await getItemType(collection, filePath);
    return itemType && isBrunoFileType(itemType) ? itemType : undefined;
}

function getFilePathAndType(uri: string) {
    const filePath = URI.parse(uri).fsPath;

    return {
        filePath,
        type:
            // The file type is already limited by the document selectors defined in the language client.
            extname(filePath) == getFileExtensionForFormat(CollectionFormat.Bru)
                ? FileTypeByExtension.Bru
                : extname(filePath) == ".js"
                  ? FileTypeByExtension.Js
                  : extname(filePath) ==
                      getFileExtensionForFormat(CollectionFormat.Yaml)
                    ? FileTypeByExtension.Yml
                    : FileTypeByExtension.Other,
    };
}
