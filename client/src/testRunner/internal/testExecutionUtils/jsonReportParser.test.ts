import { describe, it, expect } from "@jest/globals";
import { join } from "path";
import {
    useTemporaryDirectories,
    writeFilesSync,
} from "@global_shared/_testingUtils";
import { getTestFilesWithFailures } from "./jsonReportParser";

describe("getTestFilesWithFailures", () => {
    const createTemporaryDirectory = useTemporaryDirectories();

    it("returns the files with a failed test", async () => {
        const reportPath = await writeReport([
            result("passed.bru", { testResults: [{ status: "pass" }] }),
            result("failed.bru", {
                testResults: [{ status: "pass" }, { status: "fail" }],
            }),
        ]);

        expect(getFailedFiles(reportPath)).toEqual(["failed.bru"]);
    });

    it("returns the files with a failed assertion or an assertion error", async () => {
        const reportPath = await writeReport([
            result("passed.bru", { assertionResults: [{ status: "pass" }] }),
            result("failed.bru", { assertionResults: [{ status: "fail" }] }),
            result("error.bru", {
                assertionResults: [{ status: "pass", error: "broken" }],
            }),
        ]);

        expect(getFailedFiles(reportPath)).toEqual(["failed.bru", "error.bru"]);
    });

    it("returns the files with an error together with their report data", async () => {
        const reportPath = await writeReport([
            result("passed.bru"),
            result("error.bru", { error: "Connection refused" }),
        ]);

        expect(getTestFilesWithFailures(reportPath)).toEqual([
            {
                file: "error.bru",
                error: "Connection refused",
                testResults: [],
                assertionResults: [],
                request: { method: "GET" },
                response: { status: 200 },
            },
        ]);
    });

    it("returns nothing for a missing report file", async () => {
        const directory = await createTemporaryDirectory();

        expect(
            getTestFilesWithFailures(join(directory, "results.json")),
        ).toEqual([]);
    });

    it("returns nothing for a report without any entry", async () => {
        const directory = await createTemporaryDirectory();
        writeFilesSync(directory, { "results.json": "[]" });

        expect(
            getTestFilesWithFailures(join(directory, "results.json")),
        ).toEqual([]);
    });

    async function writeReport(results: object[]) {
        const directory = await createTemporaryDirectory();
        writeFilesSync(directory, {
            "results.json": JSON.stringify([{ results }]),
        });

        return join(directory, "results.json");
    }
});

function result(filename: string, additionalData: object = {}) {
    return {
        test: { filename },
        request: { method: "GET" },
        response: { status: 200 },
        testResults: [],
        assertionResults: [],
        ...additionalData,
    };
}

function getFailedFiles(reportPath: string) {
    return getTestFilesWithFailures(reportPath).map(({ file }) => file);
}
