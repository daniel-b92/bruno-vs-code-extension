import * as vscode from "vscode";
import { basename } from "path";
import { stat } from "fs/promises";
import { BrunoTreeItem, TypedCollectionData } from "@shared";
import { ExplorerCommandContext } from "./commands/interfaces";

/** Reveals the item for the given path in the collection explorer, if there is one. */
export async function tryToRevealItem(
    context: ExplorerCommandContext,
    path: string,
    treeView: vscode.TreeView<BrunoTreeItem>,
) {
    const { itemProvider, contextRootProvider, logger } = context;

    await itemProvider.ensureCacheIsLoaded();

    const maybeCollection = itemProvider.getAncestorCollectionForPath(path);

    if (!maybeCollection && contextRootProvider.findContextRootForPath(path)) {
        await tryToRevealItemInContextRoot(context, path, treeView);
        return;
    }

    if (
        maybeCollection &&
        // Sometimes when e.g. renaming a folder, the descendant file paths may not have been updated in the collection yet.
        maybeCollection.getStoredDataForPath(path)
    ) {
        const treeItem = (
            maybeCollection.getStoredDataForPath(path) as TypedCollectionData
        ).additionalData.treeItem;

        logger?.debug(
            `Starting attempt of revealing item '${
                treeItem.path
            }' in collection explorer for collection '${basename(
                maybeCollection.getRootDirectory(),
            )}'.`,
        );

        try {
            await treeView.reveal(treeItem);
        } catch (e) {
            if (e instanceof Error) {
                logger?.warn(
                    `Caught error while trying to reveal treeItem '${treeItem.getPath()}': ${e.message}`,
                );
            } else {
                logger?.warn(
                    `Caught unkown type of exception while trying to reveal item '${treeItem.getPath()}'`,
                );
            }
        }
    }
}

async function tryToRevealItemInContextRoot(
    { contextRootProvider, logger }: ExplorerCommandContext,
    path: string,
    treeView: vscode.TreeView<BrunoTreeItem>,
) {
    const stats = await stat(path).catch(() => undefined);

    if (!stats) {
        return;
    }

    const treeItem = contextRootProvider.getOrCreateItem(
        path,
        !stats.isDirectory(),
    );

    try {
        await treeView.reveal(treeItem);
    } catch (e) {
        logger?.warn(
            `Caught error while trying to reveal item '${path}' of an additional context root: ${
                e instanceof Error ? e.message : e
            }`,
        );
    }
}
