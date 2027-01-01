import { MarkdownString, TestMessage } from "vscode";
import { ScriptType } from "@global_shared";
import { escapeMarkdown } from "@shared";
import {
    isFailedCheck,
    ReportedCheck,
    ReportedRequestResult,
} from "./jsonReportParser";
import { codeBlock, fileLink, inlineCode } from "./markdown";
import { ScriptSource, ScriptSourceFinder } from "./scriptSources";

/**
 * VS Code cuts off Markdown messages after 100,000 characters.
 * So long contents are shortened separately, to prevent them from hiding the sections after them.
 */
const maxLengths = {
    body: 30_000,
    error: 5_000,
    /** Lower than for errors, since the diffs contain the complete values. */
    comparedValue: 1_000,
};

/** The script type is undefined for assertions. */
type NamedCheck = ReportedCheck & { name: string; scriptType?: ScriptType };

/**
 * @returns The message describing the failure, followed by one message with a diff for every failed check with an expected and actual value.
 * VS Code shows a diff instead of the message text, so both can't be combined in one message.
 */
export function getTestMessagesForFailedTest(
    result: ReportedRequestResult,
    scriptSourceFinder: ScriptSourceFinder,
) {
    const requestPath = result.test.filename;
    const getSourceSections = (
        scriptType: ScriptType,
        source: ScriptSource | undefined,
    ) => (source ? [formatScriptSource(source, scriptType)] : []);
    const getSourceSectionsForError = (
        errorMessage: string,
        scriptType: ScriptType,
    ) =>
        getSourceSections(
            scriptType,
            scriptSourceFinder.findSourceOfScriptError(
                requestPath,
                errorMessage,
                scriptType,
            ),
        );
    const getSourceSectionsForCheck = ({
        scriptType,
        isScriptError,
        description,
        error,
    }: NamedCheck) => {
        if (!scriptType) {
            return [];
        }

        if (isScriptError) {
            return error ? getSourceSectionsForError(error, scriptType) : [];
        }

        return description && !isNameAmbiguous(description, scriptType)
            ? getSourceSections(
                  scriptType,
                  scriptSourceFinder.findSharedSourceOfTest(
                      requestPath,
                      description,
                      scriptType,
                  ),
              )
            : [];
    };
    const checks = getNamedChecks(result);
    // If several tests with the same name have been executed, it's unknown which of them has failed.
    // The script source finder can't always detect this, e.g. for names that are determined at runtime.
    const isNameAmbiguous = (testName: string, scriptType: ScriptType) =>
        checks.filter(
            (check) =>
                check.scriptType == scriptType &&
                !check.isScriptError &&
                check.description == testName,
        ).length > 1;
    const failedChecks = checks
        .filter(isFailedCheck)
        // Script errors are the most relevant failures, since they can prevent other checks from running.
        .sort((a, b) => Number(!!b.isScriptError) - Number(!!a.isScriptError));
    const passedChecks = checks.filter((check) => !isFailedCheck(check));

    const sections = [
        getHeader(result),
        // The CLI only reports the errors of pre-request scripts like this. Errors of other scripts are reported as failed checks.
        ...(result.error
            ? [
                  "### Error",
                  ...getSourceSectionsForError(
                      result.error,
                      ScriptType.BeforeRequest,
                  ),
                  codeBlock(shorten(result.error, maxLengths.error)),
              ]
            : []),
        ...(failedChecks.length > 0
            ? [
                  `### Failed (${failedChecks.length})`,
                  ...failedChecks.map((check) =>
                      formatFailedCheck(
                          check,
                          getSourceSectionsForCheck(check),
                      ),
                  ),
              ]
            : []),
        ...(passedChecks.length > 0
            ? [
                  `### Passed (${passedChecks.length})`,
                  passedChecks
                      .map(({ name }) => `- ✓ ${escapeMarkdown(name)}`)
                      .join("\n"),
              ]
            : []),
        ...getRequestSections(result),
        ...getResponseSections(result),
    ];

    return [
        new TestMessage(new MarkdownString(sections.join("\n\n"))),
        ...failedChecks
            .filter(hasValuesToCompare)
            .map(({ name, expected, actual }) => {
                // Strings are compared as they are, unless this would hide a difference of the types.
                const areStrings =
                    typeof expected == "string" && typeof actual == "string";

                return TestMessage.diff(
                    `✗ ${name}`,
                    areStrings ? expected : stringify(expected),
                    areStrings ? actual : stringify(actual),
                );
            }),
    ];
}

function getNamedChecks({
    assertionResults = [],
    preRequestTestResults = [],
    postResponseTestResults = [],
    testResults = [],
}: ReportedRequestResult): NamedCheck[] {
    const withName = (checks: ReportedCheck[], scriptType?: ScriptType) =>
        checks.map((check): NamedCheck => {
            const name =
                check.description ??
                [check.lhsExpr, check.rhsExpr].filter(Boolean).join(" ");
            // Tests of the tests script don't need to be distinguished, and script errors name their script already.
            const suffix =
                scriptType && !check.isScriptError
                    ? {
                          [ScriptType.BeforeRequest]: " (pre-request)",
                          [ScriptType.AfterResponse]: " (post-response)",
                          [ScriptType.Tests]: "",
                      }[scriptType]
                    : "";

            return { ...check, scriptType, name: `${name}${suffix}` };
        });

    return [
        ...withName(assertionResults),
        ...withName(preRequestTestResults, ScriptType.BeforeRequest),
        ...withName(postResponseTestResults, ScriptType.AfterResponse),
        ...withName(testResults, ScriptType.Tests),
    ];
}

function getHeader({ request, response }: ReportedRequestResult) {
    const { method, url } = request ?? {};
    const hasResponse = typeof response?.status == "number";

    return [
        `**✗ ${method ? escapeMarkdown(method) : "Request failed"}**`,
        url ? inlineCode(url) : undefined,
        hasResponse ? `— ${getStatusLine(response)}` : undefined,
        hasResponse && response.responseTime != undefined
            ? `(${response.responseTime} ms)`
            : undefined,
    ]
        .filter(Boolean)
        .join(" ");
}

function formatScriptSource(
    { level, absolutePath, relativePath, line }: ScriptSource,
    scriptType: ScriptType,
) {
    const scriptName = {
        [ScriptType.BeforeRequest]: "Pre-request",
        [ScriptType.AfterResponse]: "Post-response",
        [ScriptType.Tests]: "Test",
    }[scriptType];

    return `${scriptName} script of the ${level}: ${fileLink(absolutePath, relativePath, line)}`;
}

function formatFailedCheck(check: NamedCheck, sourceSections: string[]) {
    const details = [
        check.error ? shorten(check.error, maxLengths.error) : undefined,
        hasValuesToCompare(check)
            ? [
                  `expected: ${shorten(stringify(check.expected), maxLengths.comparedValue)}`,
                  `actual:   ${shorten(stringify(check.actual), maxLengths.comparedValue)}`,
              ].join("\n")
            : undefined,
    ].filter(Boolean);
    const title = `**✗ ${escapeMarkdown(check.name)}**`;

    return [
        title,
        ...sourceSections,
        ...(details.length > 0 ? [codeBlock(details.join("\n\n"))] : []),
    ].join("\n\n");
}

/**
 * The CLI omits `actual`, if it is `undefined`. It omits `expected` as well, if the check has no expected value (e.g. `to.exist`).
 * Therefore only the presence of `expected` shows that there are two values to compare.
 *
 * For negated checks (e.g. `to.not.be.oneOf`), `expected` is the value that is not allowed, so comparing the values would be misleading.
 * They can only be recognized by their error message (e.g. `expected 400 to not be one of [ 400, 500 ]`).
 */
function hasValuesToCompare({ expected, actual, error }: ReportedCheck) {
    return (
        expected !== undefined &&
        !error?.includes(" to not ") &&
        stringify(expected) != stringify(actual)
    );
}

function getRequestSections({ request }: ReportedRequestResult) {
    const { method, url, headers, data } = request ?? {};
    const requestLine = [method, url].filter(Boolean).join(" ");

    const sections = [
        ...(requestLine ? [inlineCode(requestLine)] : []),
        ...getHeaderAndBodySections(headers, data),
    ];

    return sections.length > 0 ? ["### Request", ...sections] : [];
}

function getResponseSections({ response }: ReportedRequestResult) {
    if (typeof response?.status == "number") {
        return [
            "### Response",
            getStatusLine(response),
            ...getHeaderAndBodySections(response.headers, response.data),
        ];
    }

    // E.g. the reason why a request has been skipped
    return response?.statusText
        ? ["### Response", escapeMarkdown(response.statusText)]
        : [];
}

function getStatusLine({
    status,
    statusText,
}: NonNullable<ReportedRequestResult["response"]>) {
    return escapeMarkdown([status, statusText].filter(Boolean).join(" "));
}

function getHeaderAndBodySections(
    headers: Record<string, unknown> | null | undefined,
    body: unknown,
) {
    // Bruno uses `null` for headers that are not sent.
    const headerLines = Object.entries(headers ?? {})
        .filter(([, value]) => value != undefined)
        .flatMap(([name, value]) =>
            (Array.isArray(value) ? value : [value]).map(
                (singleValue) => `${name}: ${singleValue}`,
            ),
        );
    const hasBody = body != undefined && body !== "";

    return [
        ...(headerLines.length > 0
            ? ["**Headers**", codeBlock(headerLines.join("\n"))]
            : []),
        ...(hasBody
            ? [
                  "**Body**",
                  typeof body == "string"
                      ? bodyBlock(body, getLanguageForContentType(headers))
                      : bodyBlock(stringify(body), "json"),
              ]
            : []),
    ];
}

function bodyBlock(body: string, language?: string) {
    return codeBlock(shorten(body, maxLengths.body), language);
}

function getLanguageForContentType(
    headers: Record<string, unknown> | null | undefined,
) {
    const contentType = String(
        Object.entries(headers ?? {}).find(
            ([name]) => name.toLowerCase() == "content-type",
        )?.[1] ?? "",
    ).toLowerCase();

    return ["json", "html", "xml", "javascript"].find((language) =>
        contentType.includes(language),
    );
}

function shorten(text: string, maxLength: number) {
    return text.length > maxLength
        ? `${text.slice(0, maxLength)}\n… (shortened, ${text.length - maxLength} more characters)`
        : text;
}

function stringify(value: unknown) {
    return value === undefined ? "undefined" : JSON.stringify(value, null, 2);
}
