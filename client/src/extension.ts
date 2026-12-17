import {
    commands,
    Disposable,
    EventEmitter,
    ExtensionContext,
    ExtensionMode,
    ProgressLocation,
    tests,
    Uri,
    window,
    workspace,
} from "vscode";
import { activateRunner } from "./testRunner";
import { activateTreeView } from "./treeView";
import { OutputChannelLogger, TypedCollectionItemProvider } from "@shared";
import { activateLanguageFeatures } from "./languageFeatures";
import { suggestCreatingTsConfigsForCollections } from "./languageFeatures/suggestCreatingTsConfigsForCollections";
import { join } from "path";
import { warnAboutConflictingCollectionRoots } from "./warnAboutConflictingCollectionRoots";
import {
    LanguageClient,
    LanguageClientOptions,
    ServerOptions,
    State,
    TransportKind,
} from "vscode-languageclient/node";
import {
    CollectionModelDidChangeParams,
    CollectionModelMethod,
    CollectionModelMirror,
    ConflictingCollectionRootFiles,
} from "@global_shared";
import { ExtensionTestApi } from "./testApi";

let client: LanguageClient;

export async function activate(
    context: ExtensionContext,
): Promise<ExtensionTestApi | undefined> {
    client = createLanguagClient(context);

    const {
        collectionModel,
        testController: ctrl,
        startTestRunEmitter,
    } = createNeededHandlers(context);

    const toAwait: Thenable<void>[] = [];
    // Start the client. This will also launch the server
    toAwait.push(client.start());

    context.subscriptions.push(
        commands.registerCommand(
            "bruAsCode.restartLanguageServer",
            getCallbackForRestartingClient(),
        ),
    );

    // The collection cache is loaded lazily, as soon as something needs it.
    collectionModel.subscribeToInitialCacheLoad(
        () => void suggestCreatingTsConfigsForCollections(collectionModel),
    );

    await activateRunner(
        context,
        ctrl,
        collectionModel,
        startTestRunEmitter.event,
    );
    const { treeDataProvider } = activateTreeView(
        context,
        collectionModel,
        startTestRunEmitter,
    );

    toAwait.push(activateLanguageFeatures(context, collectionModel));

    await Promise.all(toAwait);

    // Nothing else reacts to editors that were restored on startup.
    if (hasVisibleEditorForRelevantFile(collectionModel)) {
        // Failures are logged by the model.
        collectionModel.ensureCacheIsLoaded().catch(() => undefined);
    }

    // Only for the e2e tests. Other extensions must not be able to depend on it.
    return context.extensionMode == ExtensionMode.Test
        ? {
              treeDataProvider,
              testController: ctrl,
              onDidChangeLanguageClientState: client.onDidChangeState,
          }
        : undefined;
}

function hasVisibleEditorForRelevantFile(
    collectionModel: TypedCollectionItemProvider,
) {
    return window.visibleTextEditors.some(
        ({ document: { uri, fileName } }) =>
            uri.scheme == "file" &&
            collectionModel.isFileRelevantForCollections(fileName),
    );
}

export function deactivate() {
    if (!client) {
        return undefined;
    }
    return client.stop();
}

function createLanguagClient(context: ExtensionContext) {
    // The server is implemented in node
    const serverModule = context.asAbsolutePath(
        join("server", "dist", "server.js"),
    );

    // If the extension is launched in debug mode then the debug server options are used
    // Otherwise the run options are used
    const serverOptions: ServerOptions = {
        run: { module: serverModule, transport: TransportKind.ipc },
        debug: {
            module: serverModule,
            transport: TransportKind.ipc,
        },
    };

    // The channel is created here (instead of by the client), so that it is not disposed when the client gets stopped.
    // Otherwise, output of the old server process during a restart would be written to a closed channel.
    const outputChannel = window.createOutputChannel(
        `${getExtensionNameLabel()} Language Server`,
        { log: true },
    );
    context.subscriptions.push(outputChannel);

    // Options to control the language client
    const clientOptions: LanguageClientOptions = {
        documentSelector: [
            { scheme: "file", language: "bru" },
            { scheme: "file", language: "javascript" },
            { scheme: "file", language: "yaml", pattern: "**/*.yml" },
        ],
        outputChannel,
        synchronize: {
            // Notify the server about changes of the extension's settings (e.g. for the diagnostics that depend on them).
            configurationSection: "bru-as-code",
            // Notify the server about file changes to '.clientrc files contained in the workspace
            fileEvents: workspace.createFileSystemWatcher("**/.clientrc"),
        },
    };

    const clientId = `${getExtensionNameLabel()}_LanguageClient`;

    return new LanguageClient(clientId, clientId, serverOptions, clientOptions);
}

function createNeededHandlers(context: ExtensionContext) {
    const testController = tests.createTestController(
        "bruAsCodeTestController",
        getExtensionNameLabel(),
    );

    const logger = new OutputChannelLogger(
        window.createOutputChannel(getExtensionNameLabel(), { log: true }),
    );

    const collectionModel = new CollectionModelMirror({
        workspaceFolders:
            workspace.workspaceFolders?.map((folder) => folder.uri.fsPath) ??
            [],
        sendRequest: (method, params) => client.sendRequest(method, params),
        logger,
        runInitialCacheLoad: async (load) =>
            await window.withProgress(
                {
                    location: ProgressLocation.Window,
                    title: "Loading Bruno collections...",
                },
                load,
            ),
    });

    const startTestRunEmitter = new EventEmitter<{
        uri: Uri;
        withDialog: boolean;
    }>();

    context.subscriptions.push(
        client,
        startTestRunEmitter,
        collectionModel,
        logger,
        testController,
        ...connectToLanguageServer(collectionModel),
    );

    return {
        testController,
        collectionModel,
        startTestRunEmitter,
    };
}

/** Must be called before the client is started, so that no notification of the server gets lost. */
function connectToLanguageServer(
    collectionModel: CollectionModelMirror,
): Disposable[] {
    return [
        client.onNotification(
            CollectionModelMethod.DidChange,
            (params: CollectionModelDidChangeParams) =>
                collectionModel.handleDidChange(params),
        ),
        client.onNotification(
            CollectionModelMethod.ConflictingRoots,
            (conflicts: ConflictingCollectionRootFiles[]) =>
                void warnAboutConflictingCollectionRoots(conflicts),
        ),
        // Also covers the automatic restart after a crash of the server.
        client.onDidChangeState(({ newState }) => {
            if (newState == State.Stopped) {
                collectionModel.handleServerStopped();
            } else if (newState == State.Running) {
                void collectionModel.handleServerRunning();
            }
        }),
    ];
}

function getCallbackForRestartingClient() {
    return () => {
        if (client) {
            client.restart();
        }
    };
}

function getExtensionNameLabel() {
    return "BruAsCode";
}
