import {
    TestController,
    TestItem as VscodeTestItem,
    TestRunProfile,
    TestRunRequest,
    CancellationToken,
    TestRunProfileKind,
    Event as VscodeEvent,
    Uri,
    window,
    ProgressLocation,
    ExtensionContext,
    commands,
    TextDocument,
    workspace,
} from "vscode";
import { startTestRun } from "./internal/startTestRun";
import { TestRunQueue } from "./internal/testRunQueue";
import { addTestItemAndAncestorsToTestTree } from "./testTreeUtils/addTestItemAndAncestorsToTestTree";
import { removeTestItemFromTree } from "./testTreeUtils/removeTestItemFromTree";
import { findTestItemInTree } from "./testTreeUtils/findTestItemInTree";
import { keepTestItemRangesUpToDate } from "./testTreeUtils/testItemRange";
import {
    normalizePath,
    isPathEqualOrDescendant,
    FileChangeType,
    CollectionDirectory,
    CollectionItemWithSequence,
    isCollectionDirectory,
    isRequestFileOrCollectionDirectory,
} from "@global_shared";
import {
    TypedCollectionItemProvider,
    getLoggerFromSubscriptions,
    TypedCollection,
} from "@shared";
import { showLastHtmlReport } from "./internal/testExecutionUtils/showHtmlReport";
import { openRunConfigDialog } from "./internal/testExecutionUtils/openRunConfigDialog";
import { TestRunUserInputData } from "./internal/interfaces";
import { TestRunnerDataHelper } from ".";

export async function activateRunner(
    context: ExtensionContext,
    ctrl: TestController,
    collectionItemProvider: TypedCollectionItemProvider,
    startTestRunEvent: VscodeEvent<{
        uri: Uri;
        withDialog: boolean;
    }>,
) {
    const watchingTests = new Map<
        VscodeTestItem | "ALL",
        TestRunProfile | undefined
    >();
    const queue = new TestRunQueue(ctrl);
    const testRunnerDataHelper = new TestRunnerDataHelper(ctrl);
    const logger = getLoggerFromSubscriptions(context);
    const htmlReportStorageDir = (
        context.storageUri ?? context.globalStorageUri
    ).fsPath;

    context.subscriptions.push(
        commands.registerCommand("bruAsCode.showLastHtmlReport", () =>
            showLastHtmlReport(),
        ),
    );

    handleTestTreeUpdates(ctrl, collectionItemProvider, testRunnerDataHelper);
    context.subscriptions.push(
        ...keepTestItemRangesUpToDate(ctrl, collectionItemProvider),
    );

    collectionItemProvider.subscribeToUpdates(async (updates) => {
        // Stop watching items that don't exist anymore (the deleted item itself and all of its descendants).
        // This is done for the whole batch up front, because the loop below can return early.
        for (const {
            data: { item: deletedItem },
        } of updates.filter(
            ({ updateType }) => updateType == FileChangeType.Deleted,
        )) {
            for (const watchedItem of Array.from(watchingTests.keys())) {
                if (
                    watchedItem != "ALL" &&
                    watchedItem.uri &&
                    isPathEqualOrDescendant(
                        watchedItem.uri.fsPath,
                        deletedItem.getPath(),
                    )
                ) {
                    watchingTests.delete(watchedItem);
                }
            }
        }

        for (const {
            data: { item: changedItem },
        } of updates) {
            if (watchingTests.has("ALL")) {
                await startTestRun(
                    ctrl,
                    new TestRunRequest(
                        undefined,
                        undefined,
                        watchingTests.get("ALL"),
                        true,
                    ),
                    {
                        collectionItemProvider,
                        queue,
                        htmlReportStorageDir,
                        logger,
                    },
                );
                return;
            }

            const include: VscodeTestItem[] = [];
            let profile: TestRunProfile | undefined;

            for (const [watchedItem, thisProfile] of watchingTests) {
                const cast = watchedItem as VscodeTestItem;

                // If the modified item is a descendant of a watched item, trigger a testrun for that watched item.
                if (
                    cast.uri?.fsPath
                        ? isPathEqualOrDescendant(
                              changedItem.getPath(),
                              cast.uri.fsPath,
                          )
                        : false
                ) {
                    include.push(getCurrentTestItem(cast));
                    profile = thisProfile;
                }
            }

            if (include.length) {
                await startTestRun(
                    ctrl,
                    new TestRunRequest(include, undefined, profile, true),
                    {
                        collectionItemProvider,
                        queue,
                        htmlReportStorageDir,
                        logger,
                    },
                );
            }
        }
    });
    /** The watched item could have been replaced in the test tree (e.g. because its sequence has changed). */
    function getCurrentTestItem(watchedItem: VscodeTestItem) {
        const path = (watchedItem.uri as Uri).fsPath;
        const collection =
            collectionItemProvider.getAncestorCollectionForPath(path);

        return (
            (collection && findTestItemInTree(ctrl, collection, path)) ??
            watchedItem
        );
    }

    let hasResolvedTestTree = false;
    let ongoingResolve: Promise<void> | undefined;
    /** Building the tree is expensive for large collections, so simultaneous calls (e.g. for several open documents) share one build. */
    function resolveTestTree() {
        ongoingResolve ??= (async () => {
            await addMissingTestCollectionsAndItemsToTestTree(
                ctrl,
                testRunnerDataHelper,
                collectionItemProvider.getRegisteredCollections(),
            );
            hasResolvedTestTree = true;
        })().finally(() => {
            ongoingResolve = undefined;
        });

        return ongoingResolve;
    }

    async function ensureTestTreeIsResolved() {
        await collectionItemProvider.ensureCacheIsLoaded();

        if (!hasResolvedTestTree) {
            await resolveTestTree();
        }
    }

    let ongoingReload: Promise<void> | undefined;
    /** Replaces the test tree with the current collections. */
    function reloadTestTree() {
        ongoingReload = (async () => {
            ctrl.items.replace([]);
            const collections =
                collectionItemProvider.getRegisteredCollections();

            await addMissingTestCollectionsAndItemsToTestTree(
                ctrl,
                testRunnerDataHelper,
                collections,
            );
            hasResolvedTestTree = true;
            // The displayed test tree view is only updated correctly, if you re-add the collection on top level again
            collections.forEach((collection) =>
                addCollectionTestItemToTestTree(ctrl, collection),
            );
        })();

        return ongoingReload;
    }

    collectionItemProvider.subscribeToReload(() => {
        // An unresolved test tree gets the current collections once it is resolved.
        if (hasResolvedTestTree) {
            void reloadTestTree();
        }
    });

    /**
     * The test controls in the editor (e.g. the run icon) need the test item of the file. VS Code does not resolve the
     * test tree for opened files, so this needs to be done here.
     */
    function resolveTestTreeForDocument({ uri }: TextDocument) {
        if (
            !hasResolvedTestTree &&
            uri.scheme == "file" &&
            collectionItemProvider.isFileRelevantForCollections(uri.fsPath)
        ) {
            // Failures are logged by the model.
            ensureTestTreeIsResolved().catch(() => undefined);
        }
    }

    context.subscriptions.push(
        workspace.onDidOpenTextDocument(resolveTestTreeForDocument),
    );
    // E.g. editors that are restored on startup. Nothing else loads the collections for them.
    workspace.textDocuments.forEach(resolveTestTreeForDocument);

    async function runHandler(
        request: TestRunRequest,
        cancellation: CancellationToken,
    ) {
        const { include, continuous } = request;

        // The test tree might not have been resolved yet (e.g. if the test explorer was not opened before).
        await ensureTestTreeIsResolved();

        if (!continuous) {
            return await startTestRun(ctrl, request, {
                collectionItemProvider,
                queue,
                htmlReportStorageDir,
                logger,
            });
        }

        if (include === undefined) {
            watchingTests.set("ALL", request.profile);
            cancellation.onCancellationRequested(() =>
                watchingTests.delete("ALL"),
            );
        } else {
            include.forEach((item) => watchingTests.set(item, request.profile));
            cancellation.onCancellationRequested(() =>
                include.forEach((item) => watchingTests.delete(item)),
            );
        }
    }

    ctrl.refreshHandler = () =>
        window.withProgress(
            {
                location: ProgressLocation.Window,
                title: "Refreshing Bruno test tree...",
            },
            async () => {
                ctrl.items.replace([]);
                const reloadBeforeRefresh = ongoingReload;

                await collectionItemProvider.refreshCache();

                // The subscription to the reload only rebuilds the tree, if it has been resolved before (and if the refresh succeeded).
                await (ongoingReload !== reloadBeforeRefresh
                    ? ongoingReload
                    : reloadTestTree());
            },
        );

    const defaultProfile = ctrl.createRunProfile(
        "Run Bruno Tests",
        TestRunProfileKind.Run,
        runHandler,
        true,
        undefined,
        true,
    );

    ctrl.resolveHandler = async (item) => {
        await collectionItemProvider.ensureCacheIsLoaded();

        if (!item) {
            await resolveTestTree();
            return;
        }
        const path = (item.uri as Uri).fsPath;

        const collection =
            collectionItemProvider.getAncestorCollectionForPath(path);
        if (!collection) {
            throw new Error(
                `Did not find registered collection for item with path '${path}'`,
            );
        }

        const data = collection.getStoredDataForPath(path);
        if (data && data.item instanceof CollectionDirectory) {
            await testRunnerDataHelper.addTestTreeItemsForDirectoryAndDescendants(
                collection,
                data.item,
            );

            // The displayed test tree view is only updated correctly, if you re-add the collection on top level again
            addCollectionTestItemToTestTree(ctrl, collection);
        }
    };

    startTestRunEvent(async ({ uri, withDialog }) => {
        await collectionItemProvider.ensureCacheIsLoaded();

        const showMessageForNonRunnableItem = () =>
            window.showInformationMessage(
                "No bruno tests found for selected item.",
            );
        const maybeData = collectionItemProvider.getRegisteredItemAndCollection(
            uri.fsPath,
        );

        if (!maybeData) {
            showMessageForNonRunnableItem();
            return;
        }

        const {
            collection,
            data: { item },
        } = maybeData;

        if (
            !isRequestFileOrCollectionDirectory(item) ||
            !isRelevantForTestTree(testRunnerDataHelper, collection, item)
        ) {
            showMessageForNonRunnableItem();
            return;
        }

        let userInput: TestRunUserInputData | undefined = undefined;

        if (withDialog) {
            userInput = await openRunConfigDialog(collection);

            if (!userInput) {
                return;
            }
        }

        if (!hasResolvedTestTree) {
            // The test run can only show results for items that are part of the test tree.
            await resolveTestTree();
        }

        const testItem = addTestItemAndAncestorsToTestTree(
            ctrl,
            collection,
            item,
        );

        if (!testItem) {
            showMessageForNonRunnableItem();
            return;
        }

        await startTestRun(
            ctrl,
            new TestRunRequest([testItem], undefined, defaultProfile, false),
            {
                collectionItemProvider,
                queue,
                htmlReportStorageDir,
                logger,
                userInput,
            },
        );
    });
}

async function addMissingTestCollectionsAndItemsToTestTree(
    controller: TestController,
    testRunnerDataHelper: TestRunnerDataHelper,
    registeredCollections: readonly TypedCollection[],
) {
    for (const collection of registeredCollections) {
        await testRunnerDataHelper.addTestTreeItemsForDirectoryAndDescendants(
            collection,
            collection.getStoredDataForPath(collection.getRootDirectory())
                ?.item as CollectionDirectory,
        );

        // The test tree view is only updated correctly, if you re-add the collection on top level again
        addCollectionTestItemToTestTree(controller, collection);
    }
}

function handleTestTreeUpdates(
    controller: TestController,
    collectionItemProvider: TypedCollectionItemProvider,
    testRunnerDataHelper: TestRunnerDataHelper,
) {
    collectionItemProvider.subscribeToUpdates((updates) => {
        for (const update of updates) {
            const {
                collection,
                data: { item },
                updateType,
            } = update;

            if (!isRequestFileOrCollectionDirectory(item)) {
                continue;
            }

            if (
                updateType == FileChangeType.Created &&
                isRelevantForTestTree(testRunnerDataHelper, collection, item)
            ) {
                addTestItemAndAncestorsToTestTree(controller, collection, item);
            } else if (
                updateType == FileChangeType.Modified &&
                isCollectionDirectory(item) &&
                (update.changedData?.sequenceChanged ||
                    update.changedData?.tagsChanged)
            ) {
                /* The test item of the directory is outdated (e.g. its sort text), so the directory needs to be re-added together with its descendants. */
                removeTestItemFromTree(
                    controller,
                    collection,
                    Uri.file(item.getPath()),
                );
                void testRunnerDataHelper.addTestTreeItemsForDirectoryAndDescendants(
                    collection,
                    item,
                );
            } else if (
                updateType == FileChangeType.Modified &&
                item.isFile() &&
                (update.changedData?.sequenceChanged ||
                    update.changedData?.tagsChanged)
            ) {
                if (item.getSequence() != undefined) {
                    removeTestItemFromTree(
                        controller,
                        collection,
                        Uri.file(item.getPath()),
                    );
                    addTestItemAndAncestorsToTestTree(
                        controller,
                        collection,
                        item,
                    );
                } else if (item.getSequence() == undefined) {
                    // This case can e.g. happen if the sequence in the a request file is changed to an invalid value
                    removeTestItemFromTree(
                        controller,
                        collection,
                        Uri.file(item.getPath()),
                    );
                }
            } else if (updateType == FileChangeType.Deleted) {
                /* The relevance for the test tree must not be checked here: The cache has already removed deleted items and their descendants,
                so e.g. a deleted directory never has any test files left. Removing an item that is not in the tree does nothing. */
                removeTestItemFromTree(
                    controller,
                    collection,
                    Uri.file(item.getPath()),
                );
            }

            // The test tree view is only updated correctly, if you re-add the collection on top level again
            if (
                updateType != FileChangeType.Deleted ||
                normalizePath(item.getPath()) !=
                    normalizePath(collection.getRootDirectory())
            ) {
                addCollectionTestItemToTestTree(controller, collection);
            }
        }
    });
}

function addCollectionTestItemToTestTree(
    controller: TestController,
    collection: TypedCollection,
) {
    const rootDirectory = collection.getStoredDataForPath(
        collection.getRootDirectory(),
    )?.item as CollectionDirectory | undefined;
    const testItem =
        rootDirectory &&
        addTestItemAndAncestorsToTestTree(
            controller,
            collection,
            rootDirectory,
        );

    if (testItem) {
        controller.items.add(testItem);
    }
}

function isRelevantForTestTree(
    testRunnerDataHelper: TestRunnerDataHelper,
    collection: TypedCollection,
    item: CollectionItemWithSequence,
) {
    return (
        (item.isFile() && item.getSequence() != undefined) ||
        (isCollectionDirectory(item) &&
            testRunnerDataHelper.getTestFileDescendants(collection, item)
                .length > 0)
    );
}
