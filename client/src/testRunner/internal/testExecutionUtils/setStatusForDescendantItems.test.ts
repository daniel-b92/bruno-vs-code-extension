import { describe, it, expect, jest } from "@jest/globals";
import { TestMessage, TestRun, TestItem } from "vscode";
import { join } from "path";
import {
    useTemporaryDirectories,
    writeFilesSync,
} from "@global_shared/_testingUtils";
import {
    createDirectoryItem as dir,
    createFakeTestRun,
    createRequestFileItem as file,
    createTestTree,
    testTreeRoot as root,
} from "../../../_testingUtils";
import { setStatusForDescendantItems } from "./setStatusForDescendantItems";

describe("setStatusForDescendantItems", () => {
    const createTemporaryDirectory = useTemporaryDirectories();

    it("marks failed files and their directories as failed and all other items as passed", async () => {
        const { statuses, run } = await setStatuses(
            [
                dir("/collection/folder"),
                file("/collection/folder/failed.bru"),
                file("/collection/folder/passed.bru"),
                file("/collection/other.bru"),
            ],
            ["folder/failed.bru"],
        );

        expect(statuses).toEqual({
            "/collection/folder": "failed",
            "/collection/folder/failed.bru": "failed",
            "/collection/folder/passed.bru": "passed",
            "/collection/other.bru": "passed",
        });
        expect(getFailureMessages(run)).toEqual({
            "/collection/folder": "A test in the directory failed.",
            "/collection/folder/failed.bru":
                expect.stringContaining("error: Failure"),
        });
    });

    it("does not mark a directory as failed, whose name is only a prefix of the failed directory", async () => {
        const { statuses } = await setStatuses(
            [
                dir("/collection/user"),
                file("/collection/user/get.bru"),
                dir("/collection/users"),
                file("/collection/users/get.bru"),
            ],
            ["users/get.bru"],
        );

        expect(statuses).toEqual({
            "/collection/user": "passed",
            "/collection/user/get.bru": "passed",
            "/collection/users": "failed",
            "/collection/users/get.bru": "failed",
        });
    });

    it("only marks the reported file as failed, if the names of other files contain its path", async () => {
        const { statuses } = await setStatuses(
            [
                file("/collection/metadata.bru"),
                dir("/collection/folder"),
                file("/collection/folder/data.bru"),
                file("/collection/data.bru"),
            ],
            ["data.bru"],
        );

        expect(statuses).toEqual({
            "/collection/metadata.bru": "passed",
            "/collection/folder": "passed",
            "/collection/folder/data.bru": "passed",
            "/collection/data.bru": "failed",
        });
    });

    it("marks all items as skipped if there is no report file", async () => {
        const { statuses, items, run } = await setStatuses(
            [dir("/collection/folder"), file("/collection/folder/a.bru")],
            undefined,
        );

        expect(statuses).toEqual({
            "/collection/folder": "skipped",
            "/collection/folder/a.bru": "skipped",
        });
        expect(items.map(({ busy }) => busy)).toEqual([false, false]);
        expect(run.appendOutput).toHaveBeenCalled();
    });

    it("marks all items as skipped if the report does not have any entry", async () => {
        const { statuses } = await setStatuses(
            [file("/collection/a.bru")],
            "emptyReport",
        );

        expect(statuses).toEqual({ "/collection/a.bru": "skipped" });
    });

    /**
     * Sets the statuses for the descendants of the collection root.
     * @param failedFiles Paths relative to the collection root, like in the report of the Bruno CLI. If undefined, no report file is written.
     */
    async function setStatuses(
        collectionItems: Parameters<typeof createTestTree>[0],
        failedFiles: string[] | "emptyReport" | undefined,
    ) {
        const { getTestItem } = createTestTree(collectionItems);
        const items = collectionItems.map((item) =>
            getTestItem(item.getPath()),
        );
        for (const item of items) {
            item.busy = true;
        }

        const directory = await createTemporaryDirectory();
        const reportPath = join(directory, "results.json");

        if (failedFiles) {
            writeFilesSync(directory, {
                "results.json": JSON.stringify(
                    failedFiles == "emptyReport"
                        ? []
                        : [{ results: failedFiles.map(failedResult) }],
                ),
            });
        }

        const run = createFakeTestRun();
        setStatusForDescendantItems(
            getTestItem(root),
            reportPath,
            root,
            run,
            "\r\n",
        );

        return { items, run, statuses: getStatuses(run) };
    }
});

function failedResult(filename: string) {
    return {
        test: { filename },
        request: {},
        response: {},
        error: "Failure",
        testResults: [],
        assertionResults: [],
    };
}

function getStatuses(run: TestRun) {
    return Object.fromEntries(
        (["passed", "failed", "skipped"] as const).flatMap((status) =>
            jest
                .mocked(run[status])
                .mock.calls.map(([item]) => [item.uri!.fsPath, status]),
        ),
    );
}

function getFailureMessages(run: TestRun) {
    return Object.fromEntries(
        jest
            .mocked(run.failed)
            .mock.calls.map(([item, message]) => [
                (item as TestItem).uri!.fsPath,
                (message as TestMessage).message,
            ]),
    );
}
