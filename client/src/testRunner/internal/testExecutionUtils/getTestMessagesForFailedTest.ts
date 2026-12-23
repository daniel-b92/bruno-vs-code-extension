import { MarkdownString, TestMessage } from "vscode";
import { ScriptType } from "@global_shared";
import {
    isFailedCheck,
    ReportedCheck,
    ReportedRequestResult,
} from "./jsonReportParser";
import { codeBlock, escapeMarkdown, fileLink, inlineCode } from "./markdown";
import {
    ScriptErrorSource,
    ScriptErrorSourceFinder,
} from "./scriptErrorSources";

type NamedCheck = ReportedCheck & { name: string };

/**
 * @returns The message describing the failure, followed by one message with a diff for every failed check with an expected and actual value.
 * VS Code shows a diff instead of the message text, so both can't be combined in one message.
 */
export function getTestMessagesForFailedTest(
    result: ReportedRequestResult,
    findScriptErrorSource: ScriptErrorSourceFinder,
) {
    const getSourceSections = (
        errorMessage: string | undefined,
        scriptType: ScriptType | undefined,
    ) => {
        const source =
            errorMessage && scriptType
                ? findScriptErrorSource(
                      result.test.filename,
                      errorMessage,
                      scriptType,
                  )
                : undefined;

        return source ? [formatScriptErrorSource(source, scriptType!)] : [];
    };
    const checks = getNamedChecks(result);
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
                  ...getSourceSections(result.error, ScriptType.BeforeRequest),
                  codeBlock(result.error),
              ]
            : []),
        ...(failedChecks.length > 0
            ? [
                  `### Failed (${failedChecks.length})`,
                  ...failedChecks.map((check) =>
                      formatFailedCheck(
                          check,
                          getSourceSections(
                              check.error,
                              getTypeOfFailedScript(check),
                          ),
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
            .filter(hasExpectedValue)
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
    const withName = (checks: ReportedCheck[], scriptType?: string) =>
        checks.map((check) => {
            const name =
                check.description ??
                [check.lhsExpr, check.rhsExpr].filter(Boolean).join(" ");

            return {
                ...check,
                name:
                    scriptType && !check.isScriptError
                        ? `${name} (${scriptType})`
                        : name,
            };
        });

    return [
        ...withName(assertionResults),
        ...withName(preRequestTestResults, "pre-request"),
        ...withName(postResponseTestResults, "post-response"),
        ...withName(testResults),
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

function getTypeOfFailedScript({ isScriptError, description }: ReportedCheck) {
    if (!isScriptError) {
        return undefined;
    }

    // The descriptions that the CLI uses for script errors
    switch (description) {
        case "Post-Response Script Error":
            return ScriptType.AfterResponse;
        case "Test Script Error":
            return ScriptType.Tests;
        default:
            return undefined;
    }
}

function formatScriptErrorSource(
    { level, absolutePath, relativePath, line }: ScriptErrorSource,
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
        check.error,
        hasExpectedValue(check)
            ? `expected: ${stringify(check.expected)}\nactual:   ${stringify(check.actual)}`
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
 */
function hasExpectedValue(check: ReportedCheck) {
    return check.expected !== undefined;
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
                      ? codeBlock(body, getLanguageForContentType(headers))
                      : codeBlock(stringify(body), "json"),
              ]
            : []),
    ];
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

function stringify(value: unknown) {
    return value === undefined ? "undefined" : JSON.stringify(value, null, 2);
}
