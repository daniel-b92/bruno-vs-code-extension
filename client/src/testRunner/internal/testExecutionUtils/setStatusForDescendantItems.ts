import { resolve } from "path";
import { TestMessage, TestRun, TestItem as vscodeTestItem } from "vscode";
import { getTestItemDescendants } from "../../testTreeUtils/getTestItemDescendants";
import { isPathEqualOrDescendant, normalizePath } from "@global_shared";
import {
    filterTestFilesWithFailures,
    getResultsFromJsonReport,
} from "./jsonReportParser";
import { getTestMessagesForFailedTest } from "./getTestMessagesForFailedTest";
import { ScriptErrorSourceFinder } from "./scriptErrorSources";

export function setStatusForDescendantItems(
    testDirectoryItem: vscodeTestItem,
    jsonReportPath: string,
    collectionRootDirectory: string,
    options: TestRun,
    lineBreakForRunOutput: string,
    findScriptErrorSource: ScriptErrorSourceFinder,
) {
    const results = getResultsFromJsonReport(jsonReportPath);

    if (!results) {
        options.appendOutput(
            `Could not find any results in a JSON report file.${lineBreakForRunOutput}`,
        );
        options.appendOutput(
            `Therefore cannot determine status of descendant test items. Will set status 'skipped' for all.${lineBreakForRunOutput}`,
        );
        getTestItemDescendants(testDirectoryItem).forEach((child) => {
            child.busy = false;
            options.skipped(child);
        });
        return;
    }

    const testFileDescendants = getTestItemDescendants(
        testDirectoryItem,
    ).filter((descendant) => !isFolder(descendant));

    const failedTests = filterTestFilesWithFailures(results).flatMap(
        (result) => {
            // The 'filename' field from the JSON report is relative to the collection root directory
            const item = testFileDescendants.find(
                (descendant) =>
                    normalizePath(descendant.uri!.fsPath, false) ==
                    normalizePath(
                        resolve(collectionRootDirectory, result.test.filename),
                        false,
                    ),
            );

            return item ? [{ item, result }] : [];
        },
    );

    getTestItemDescendants(testDirectoryItem).forEach((child) => {
        if (!child.uri) {
            throw new Error(
                `Child directory item to run does not have a URI! Item: ${JSON.stringify(
                    child,
                    null,
                    2,
                )}`,
            );
        }
        const childPath = child.uri.fsPath!;
        child.busy = false;

        const maybeTestFailure = failedTests.find((failed) =>
            isPathEqualOrDescendant(failed.item.uri!.fsPath, childPath),
        );

        if (!maybeTestFailure) {
            options.passed(child);
        } else if (!isFolder(child)) {
            // Only log details on failure for failed test file
            options.failed(
                child,
                getTestMessagesForFailedTest(
                    maybeTestFailure.result,
                    findScriptErrorSource,
                ),
            );
        } else {
            // For ancestor test directories only log generic message
            options.failed(
                child,
                new TestMessage("A test in the directory failed."),
            );
        }
    });
}

function isFolder(testItem: vscodeTestItem) {
    return testItem.canResolveChildren;
}
