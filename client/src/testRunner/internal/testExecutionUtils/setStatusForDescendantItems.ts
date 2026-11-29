import { resolve } from "path";
import { TestMessage, TestRun, TestItem as vscodeTestItem } from "vscode";
import { getTestItemDescendants } from "../../testTreeUtils/getTestItemDescendants";
import { isPathEqualOrDescendant, normalizePath } from "@global_shared";
import {
    filterTestFilesWithFailures,
    getResultsFromJsonReport,
} from "./jsonReportParser";
import { getTestMessageForFailedTest } from "./getTestMessageForFailedTest";

export function setStatusForDescendantItems(
    testDirectoryItem: vscodeTestItem,
    jsonReportPath: string,
    collectionRootDirectory: string,
    options: TestRun,
    lineBreakForRunOutput: string,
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

    const failedTests = filterTestFilesWithFailures(results)
        .map((failedTest) => ({
            // The 'filename' field from the JSON report is relative to the collection root directory
            item: testFileDescendants.find(
                (descendant) =>
                    normalizePath(descendant.uri!.fsPath, false) ==
                    normalizePath(
                        resolve(collectionRootDirectory, failedTest.file),
                        false,
                    ),
            ),
            request: failedTest.request,
            response: failedTest.response,
            testResults: failedTest.testResults,
            assertionResults: failedTest.assertionResults,
            error: failedTest.error,
        }))
        .filter((failed) => failed.item != undefined) as {
        item: vscodeTestItem;
        request: Record<string, string | object>;
        response: Record<string, string | number | object>;
        testResults: Record<string, string>[];
        assertionResults: Record<string, string>[];
        error?: string;
    }[];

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
                getTestMessageForFailedTest(
                    {
                        ...maybeTestFailure,
                    },
                    lineBreakForRunOutput,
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
