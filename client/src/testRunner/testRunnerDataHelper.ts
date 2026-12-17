import * as vscode from "vscode";
import { addTestItemAndAncestorsToTestTree } from ".";
import {
    isPathEqualOrDescendant,
    CollectionDirectory,
    CollectionItemWithSequence,
    isRequestFile,
} from "@global_shared";
import { TypedCollection } from "@shared";

export class TestRunnerDataHelper {
    constructor(private testController: vscode.TestController) {}

    public async addTestTreeItemsForDirectoryAndDescendants(
        collectionForDirectory: TypedCollection,
        directory: CollectionDirectory,
    ) {
        const relevantFiles = this.getTestFileDescendants(
            collectionForDirectory,
            directory,
        );

        for (const item of relevantFiles) {
            addTestItemAndAncestorsToTestTree(
                this.testController,
                collectionForDirectory,
                item,
            );
        }
    }

    public getTestFileDescendants(
        collectionForDirectory: TypedCollection,
        directory: CollectionDirectory,
    ) {
        return collectionForDirectory
            .getAllStoredDataForCollection()
            .slice()
            .map(({ item }) => item)
            .filter(
                (item) =>
                    item.isFile() &&
                    isPathEqualOrDescendant(
                        item.getPath(),
                        directory.getPath(),
                    ) &&
                    isRequestFile(item) &&
                    item.getSequence() != undefined,
            ) as CollectionItemWithSequence[];
    }
}
