import { existsSync, readFileSync } from "fs";

type JsonReportData = {
    results: {
        test: {
            filename: string;
        };
        request: unknown;
        response: unknown;
        error?: string;
        testResults: { status: "pass" | "fail" }[];
        assertionResults: { status: "pass" | "fail"; error?: string }[];
    }[];
}[];

/**
 * @returns `undefined`, if there is no report file or the report does not have any entry.
 */
export const getResultsFromJsonReport = (jsonReportPath: string) => {
    if (!existsSync(jsonReportPath)) {
        return undefined;
    }

    const reportData = JSON.parse(
        readFileSync(jsonReportPath).toString(),
    ) as JsonReportData;

    return reportData[0]?.results;
};

export const getTestFilesWithFailures = (jsonReportPath: string) =>
    filterTestFilesWithFailures(getResultsFromJsonReport(jsonReportPath) ?? []);

export const filterTestFilesWithFailures = (
    results: JsonReportData[number]["results"],
) => {
    const resultsWithFailures = results.filter(
        (result) =>
            result.testResults.some(
                (testResult) => testResult.status == "fail",
            ) ||
            result.assertionResults.some(
                (result) =>
                    result.status == "fail" || result.error != undefined,
            ) ||
            result.error != undefined,
    );

    return resultsWithFailures.map((res) => ({
        file: res.test.filename,
        testResults: res.testResults,
        assertionResults: res.assertionResults,
        error: res.error,
        request: res.request,
        response: res.response,
    }));
};
