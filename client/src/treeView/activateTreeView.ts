import { CollectionExplorer } from "./internal/collectionExplorer";
import { initializeSequenceGapsHint } from "./internal/explorer/sequenceUtils/sequenceGapsHint";
import { EventEmitter, ExtensionContext, Uri } from "vscode";
import {
    TypedCollectionItemProvider,
    getLoggerFromSubscriptions,
} from "../shared";

export function activateTreeView(
    context: ExtensionContext,
    itemProvider: TypedCollectionItemProvider,
    startTestRunEmitter: EventEmitter<{
        uri: Uri;
        withDialog: boolean;
    }>,
) {
    initializeSequenceGapsHint(context);
    const collectionExplorer = new CollectionExplorer(
        itemProvider,
        startTestRunEmitter,
        getLoggerFromSubscriptions(context),
    );
    context.subscriptions.push(collectionExplorer);

    return { treeDataProvider: collectionExplorer.treeDataProvider };
}
