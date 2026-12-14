import {
    commands,
    EventEmitter,
    ExtensionContext,
    ExtensionMode,
    ProgressLocation,
    tests,
    Uri,
    window,
    workspace,
} from "vscode";
import { activateRunner, TestRunnerDataHelper } from "./testRunner";
import { activateTreeView } from "./treeView";
import {
    OutputChannelLogger,
    AdditionalCollectionData,
    FileSystemCacheSyncingHelper,
    BrunoTreeItem,
    getIconForItem,
    TypedCollectionItemProvider,
} from "@shared";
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
import { Evt } from "evt";
import {
    CollectionWatcher,
    FileChangedEvent,
    CollectionItem,
    isCollectionItemWithTags,
    isRequestFileOrCollectionDirectory,
    CollectionItemProvider,
    getPathsToIgnoreForCollections,
    AdditionalCollectionSimpleDataProvider,
    AdditionalCollectionDataProviderType,
} from "@global_shared";
import { ExtensionTestApi } from "./testApi";

let client: LanguageClient;

export async function activate(
    context: ExtensionContext,
): Promise<ExtensionTestApi | undefined> {
    client = createLanguagClient(context);

    const toAwait: Thenable<void>[] = [];
    // Start the client. This will also launch the server
    toAwait.push(client.start());

    const {
        collectionItemProvider,
        testController: ctrl,
        startTestRunEmitter,
        cacheSyncingHelper,
    } = createNeededHandlers(context);

    context.subscriptions.push(
        commands.registerCommand(
            "bruAsCode.restartLanguageServer",
            getCallbackForRestartingClient(),
        ),
    );

    // The collection cache is loaded lazily, as soon as something needs it.
    collectionItemProvider.subscribeToInitialCacheLoad(
        () =>
            void suggestCreatingTsConfigsForCollections(collectionItemProvider),
    );

    await activateRunner(
        context,
        ctrl,
        collectionItemProvider,
        startTestRunEmitter.event,
    );
    const { treeDataProvider } = activateTreeView(
        context,
        collectionItemProvider,
        cacheSyncingHelper,
        startTestRunEmitter,
    );

    toAwait.push(activateLanguageFeatures(context, collectionItemProvider));

    await Promise.all(toAwait);

    // Nothing else reacts to editors that were restored on startup.
    if (hasVisibleEditorForRelevantFile(collectionItemProvider)) {
        void collectionItemProvider.ensureCacheIsLoaded();
    }

    // Only for the e2e tests. Other extensions must not be able to depend on it.
    return context.extensionMode == ExtensionMode.Test
        ? { treeDataProvider, testController: ctrl }
        : undefined;
}

function hasVisibleEditorForRelevantFile(
    collectionItemProvider: TypedCollectionItemProvider,
) {
    return window.visibleTextEditors.some(
        ({ document: { uri, fileName } }) =>
            uri.scheme == "file" &&
            collectionItemProvider.isFileRelevantForCollections(fileName),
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

    const fileChangedEmitter = Evt.create<FileChangedEvent>();
    const collectionWatcher = new CollectionWatcher(
        fileChangedEmitter,
        workspace.workspaceFolders?.map((folder) => folder.uri.fsPath) ?? [],
        logger,
    );

    const testRunnerDataHelper = new TestRunnerDataHelper(testController);

    const cacheRefreshNotifier = Evt.create<void>();
    const cacheRefreshNotifierContext = Evt.newCtx();
    cacheRefreshNotifier.attach(
        cacheRefreshNotifierContext,
        // Whenever a full cache refresh is triggered, also restart the server to refresh the server-side cache, too.
        () =>
            client.state == State.Running
                ? getCallbackForRestartingClient()()
                : logger.debug(
                      `Skipping restart of language client on cache refresh, since it does not have status 'Running'.`,
                  ),
    );
    const collectionItemProvider =
        new CollectionItemProvider<AdditionalCollectionData>({
            collectionWatcher,
            workspaceFolders:
                workspace.workspaceFolders?.map(
                    (folder) => folder.uri.fsPath,
                ) ?? [],
            additionalDataProvider:
                getAdditionalCollectionDataProvider(testRunnerDataHelper),
            filePathsToIgnore: getPathsToIgnoreForCollections(),
            cacheRefreshNotifier,
            logger,
            onConflictingCollectionRootFiles: (conflicts) =>
                void warnAboutConflictingCollectionRoots(conflicts),
            runInitialCacheLoad: async (load) =>
                await window.withProgress(
                    {
                        location: ProgressLocation.Window,
                        title: "Loading Bruno collections...",
                    },
                    load,
                ),
        });

    const cacheSyncingHelper = new FileSystemCacheSyncingHelper(
        collectionItemProvider,
        logger,
    );

    const startTestRunEmitter = new EventEmitter<{
        uri: Uri;
        withDialog: boolean;
    }>();

    context.subscriptions.push(
        client,
        startTestRunEmitter,
        collectionItemProvider,
        collectionWatcher,
        testRunnerDataHelper,
        logger,
        testController,
        { dispose: () => cacheRefreshNotifierContext.done() },
    );

    return {
        testController,
        logger,
        fileChangedEmitter,
        collectionWatcher,
        testRunnerDataHelper,
        collectionItemProvider,
        startTestRunEmitter,
        cacheSyncingHelper,
        cacheRefreshNotifier,
    };
}

function getAdditionalCollectionDataProvider(
    testRunnerDataHelper: TestRunnerDataHelper,
): AdditionalCollectionSimpleDataProvider<AdditionalCollectionData> {
    return {
        paramType: AdditionalCollectionDataProviderType.SimpleCollectionItem,
        callback: (
            item: CollectionItem,
            isCollectionRoot: boolean,
            isCollectionRootFile: boolean,
        ) => ({
            treeItem: new BrunoTreeItem(
                item.getPath(),
                item.isFile(),
                isCollectionRoot,
                isRequestFileOrCollectionDirectory(item)
                    ? item.getSequence()
                    : undefined,
                isCollectionItemWithTags(item) ? item.getTags() : undefined,
                getIconForItem(item, isCollectionRootFile, isCollectionRoot),
            ),
            testItem: testRunnerDataHelper.createVsCodeTestItem(item),
        }),
        isAdditionalDataOutdated(
            { treeItem: oldTreeItem },
            { treeItem: newTreeItem },
        ) {
            return (
                oldTreeItem.description != newTreeItem.description ||
                oldTreeItem.tooltip != newTreeItem.tooltip
            );
        },
    };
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
