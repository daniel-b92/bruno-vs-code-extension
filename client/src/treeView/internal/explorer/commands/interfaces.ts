import {
    TypedCollectionItemProvider,
    FileSystemCacheSyncingHelper,
    OutputChannelLogger,
} from "@shared";
import { ContextRootItemProvider } from "../../contextRoots/contextRootItemProvider";
import { BrunoTreeItemProvider } from "../../brunoTreeItemProvider";

/** What the commands and the drag and drop of the collection explorer depend on. */
export interface ExplorerCommandContext {
    treeViewId: string;
    itemProvider: TypedCollectionItemProvider;
    cacheSyncingHelper: FileSystemCacheSyncingHelper;
    contextRootProvider: ContextRootItemProvider;
    treeDataProvider: BrunoTreeItemProvider;
    logger?: OutputChannelLogger;
}
