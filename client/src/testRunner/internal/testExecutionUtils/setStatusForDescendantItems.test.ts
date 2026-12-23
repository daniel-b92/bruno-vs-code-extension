import { describe, it, expect, jest } from "@jest/globals";
import { TestMessage, TestRun, TestItem } from "vscode";
import { join } from "path";
import {
    useTemporaryDirectories,
    writeFilesSync,
} from "@global_shared/_testingUtils";
import {
    createDirectoryItem as dir,
    createFakeScriptSourceFinder,
    createFakeTestRun,
    createRequestFileItem as file,
    createTestTree,
    testTreeRoot as root,
    inTestTreeRoot,
} from "../../../_testingUtils";
import { setStatusForDescendantItems } from "./setStatusForDescendantItems";

describe("setStatusForDescendantItems", () => {
    const createTemporaryDirectory = useTemporaryDirectories();

    it("marks failed files and their directories as failed and all other items as passed", async () => {
        const { statuses, run } = await setStatuses(
            [
                dir(inTestTreeRoot("folder")),
                file(inTestTreeRoot("folder/failed.bru")),
                file(inTestTreeRoot("folder/passed.bru")),
                file(inTestTreeRoot("other.bru")),
            ],
            ["folder/failed.bru"],
        );

        expect(statuses).toEqual({
            [inTestTreeRoot("folder")]: "failed",
            [inTestTreeRoot("folder/failed.bru")]: "failed",
            [inTestTreeRoot("folder/passed.bru")]: "passed",
            [inTestTreeRoot("other.bru")]: "passed",
        });
        expect(getFailureMessages(run)).toEqual({
            [inTestTreeRoot("folder")]: "A test in the directory failed.",
            [inTestTreeRoot("folder/failed.bru")]: [
                expect.objectContaining({
                    message: expect.objectContaining({
                        value: expect.stringContaining("Failure"),
                    }),
                }),
            ],
        });
    });

    it("does not mark a directory as failed, whose name is only a prefix of the failed directory", async () => {
        const { statuses } = await setStatuses(
            [
                dir(inTestTreeRoot("user")),
                file(inTestTreeRoot("user/get.bru")),
                dir(inTestTreeRoot("users")),
                file(inTestTreeRoot("users/get.bru")),
            ],
            ["users/get.bru"],
        );

        expect(statuses).toEqual({
            [inTestTreeRoot("user")]: "passed",
            [inTestTreeRoot("user/get.bru")]: "passed",
            [inTestTreeRoot("users")]: "failed",
            [inTestTreeRoot("users/get.bru")]: "failed",
        });
    });

    it("only marks the reported file as failed, if the names of other files contain its path", async () => {
        const { statuses } = await setStatuses(
            [
                file(inTestTreeRoot("metadata.bru")),
                dir(inTestTreeRoot("folder")),
                file(inTestTreeRoot("folder/data.bru")),
                file(inTestTreeRoot("data.bru")),
            ],
            ["data.bru"],
        );

        expect(statuses).toEqual({
            [inTestTreeRoot("metadata.bru")]: "passed",
            [inTestTreeRoot("folder")]: "passed",
            [inTestTreeRoot("folder/data.bru")]: "passed",
            [inTestTreeRoot("data.bru")]: "failed",
        });
    });

    it("marks all items as skipped if there is no report file", async () => {
        const { statuses, items, run } = await setStatuses(
            [
                dir(inTestTreeRoot("folder")),
                file(inTestTreeRoot("folder/a.bru")),
            ],
            undefined,
        );

        expect(statuses).toEqual({
            [inTestTreeRoot("folder")]: "skipped",
            [inTestTreeRoot("folder/a.bru")]: "skipped",
        });
        expect(items.map(({ busy }) => busy)).toEqual([false, false]);
        expect(run.appendOutput).toHaveBeenCalled();
    });

    it("marks all items as skipped if the report does not have any entry", async () => {
        const { statuses } = await setStatuses(
            [file(inTestTreeRoot("a.bru"))],
            "emptyReport",
        );

        expect(statuses).toEqual({ [inTestTreeRoot("a.bru")]: "skipped" });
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
            createFakeScriptSourceFinder(),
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
                Array.isArray(message)
                    ? message
                    : (message as TestMessage).message,
            ]),
    );
}
