import { existsSync, readFileSync } from "fs";

/** A test or an assertion. Depending on its kind and the CLI version and sandbox, some fields are missing. */
export type ReportedCheck = {
    status: "pass" | "fail";
    error?: string;
    // Only for assertions
    lhsExpr?: string;
    rhsExpr?: string;
    // Only for tests
    description?: string;
    isScriptError?: boolean;
    expected?: unknown;
    actual?: unknown;
};

export type ReportedRequestResult = {
    test: {
        filename: string;
    };
    request?: {
        method?: string | null;
        url?: string | null;
        headers?: Record<string, unknown> | null;
        data?: unknown;
    };
    response?: {
        /** A string (e.g. 'error' or 'skipped'), if there is no response. */
        status?: number | string;
        statusText?: string | null;
        headers?: Record<string, unknown> | null;
        data?: unknown;
        responseTime?: number | string;
    };
    error?: string | null;
    testResults?: ReportedCheck[];
    assertionResults?: ReportedCheck[];
    preRequestTestResults?: ReportedCheck[];
    postResponseTestResults?: ReportedCheck[];
};

type JsonReportData = {
    results: ReportedRequestResult[];
}[];

export const isFailedCheck = ({ status, error }: ReportedCheck) =>
    status == "fail" || error != undefined;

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

export const filterTestFilesWithFailures = (results: ReportedRequestResult[]) =>
    results.filter(
        (result) =>
            result.error != undefined ||
            [
                result.assertionResults,
                result.preRequestTestResults,
                result.postResponseTestResults,
                result.testResults,
            ].some((checks) => checks?.some(isFailedCheck)),
    );
