import { describe, it, expect, jest } from "@jest/globals";
import { MarkdownString, TestMessage } from "vscode";
import { resolve } from "path";
import { pathToFileURL } from "url";
import { ScriptType } from "@global_shared";
import { getTestMessagesForFailedTest } from "./getTestMessagesForFailedTest";
import { ReportedRequestResult } from "./jsonReportParser";
import { ScriptErrorSourceFinder } from "./scriptErrorSources";

describe("getTestMessagesForFailedTest", () => {
    it("shows the failed checks before the passed ones, the request and the response", () => {
        const markdown = getMarkdown({
            request: {
                method: "GET",
                url: "https://api.test/users/1",
                headers: { accept: "*/*", "content-type": null },
            },
            response: {
                status: 404,
                statusText: "Not Found",
                responseTime: 312,
                headers: {
                    "content-type": "application/json; charset=utf-8",
                    "set-cookie": ["a=1", "b=2"],
                },
                data: { error: "not found" },
            },
            error: null,
            assertionResults: [
                {
                    status: "fail",
                    lhsExpr: "res.status",
                    rhsExpr: "eq 200",
                    error: "expected 404 to equal 200",
                },
                {
                    status: "pass",
                    lhsExpr: "res.body.error",
                    rhsExpr: "isDefined",
                },
            ],
            testResults: [
                { status: "fail", description: "has_name", error: "no name" },
                { status: "pass", description: "responds" },
            ],
        });

        expect(markdown).toBe(
            [
                "**✗ GET** `https://api.test/users/1` — 404 Not Found (312 ms)",
                "### Failed (2)",
                "**✗ res\\.status eq 200**",
                "```\nexpected 404 to equal 200\n```",
                "**✗ has\\_name**",
                "```\nno name\n```",
                "### Passed (2)",
                "- ✓ res\\.body\\.error isDefined\n- ✓ responds",
                "### Request",
                "`GET https://api.test/users/1`",
                "**Headers**",
                "```\naccept: */*\n```",
                "### Response",
                "404 Not Found",
                "**Headers**",
                "```\ncontent-type: application/json; charset=utf-8\nset-cookie: a=1\nset-cookie: b=2\n```",
                "**Body**",
                '```json\n{\n  "error": "not found"\n}\n```',
            ].join("\n\n"),
        );
    });

    it("shows the error of a request that could not be sent and leaves out the response", () => {
        const markdown = getMarkdown({
            request: { method: "GET", url: "http://localhost:1" },
            response: {
                status: "error",
                statusText: null,
                headers: null,
                data: null,
                responseTime: 0,
            },
            error: "connect ECONNREFUSED 127.0.0.1:1",
            assertionResults: [],
            testResults: [],
        });

        expect(markdown).toBe(
            [
                "**✗ GET** `http://localhost:1`",
                "### Error",
                "```\nconnect ECONNREFUSED 127.0.0.1:1\n```",
                "### Request",
                "`GET http://localhost:1`",
            ].join("\n\n"),
        );
    });

    it("works for a report without any optional fields", () => {
        expect(getMarkdown({ error: "Invalid file" })).toBe(
            [
                "**✗ Request failed**",
                "### Error",
                "```\nInvalid file\n```",
            ].join("\n\n"),
        );
    });

    it("shows why a request has been skipped", () => {
        expect(
            getMarkdown({
                response: {
                    status: "skipped",
                    statusText: "request skipped via pre-request script",
                },
            }),
        ).toContain("### Response\n\nrequest skipped via pre\\-request script");
    });

    it("lists script errors first and marks the tests of scripts", () => {
        const markdown = getMarkdown({
            assertionResults: [
                { status: "fail", lhsExpr: "res.status", rhsExpr: "eq 200" },
            ],
            preRequestTestResults: [{ status: "fail", description: "before" }],
            postResponseTestResults: [
                { status: "pass", description: "after" },
                {
                    status: "fail",
                    description: "Post-Response Script Error",
                    error: "'foo' is not defined",
                    isScriptError: true,
                },
            ],
            testResults: [],
        });

        expect(markdown).toContain(
            [
                "### Failed (3)",
                "**✗ Post\\-Response Script Error**",
                "```\n'foo' is not defined\n```",
                "**✗ res\\.status eq 200**",
                "**✗ before \\(pre\\-request\\)**",
                "### Passed (1)",
                "- ✓ after \\(post\\-response\\)",
            ].join("\n\n"),
        );
    });

    it("shows expected and actual values and adds a diff for them", () => {
        const messages = getTestMessagesForFailedTest(
            {
                test: { filename: "request.bru" },
                testResults: [
                    {
                        status: "fail",
                        description: "name",
                        error: "expected undefined to equal 'Ann'",
                        expected: "Ann",
                    },
                    {
                        status: "fail",
                        description: "greeting",
                        expected: "Hello",
                        actual: "Hi",
                    },
                    {
                        status: "fail",
                        description: "id",
                        expected: "1",
                        actual: 1,
                    },
                    // Checks without an expected value, e.g. `to.exist`
                    { status: "fail", description: "exists", actual: null },
                ],
            },
            () => undefined,
        );

        expect((messages[0].message as MarkdownString).value).toContain(
            "```\nexpected undefined to equal 'Ann'\n\nexpected: \"Ann\"\nactual:   undefined\n```",
        );
        expect(messages.slice(1).map(toDiff)).toEqual([
            ["✗ name", '"Ann"', "undefined"],
            ["✗ greeting", "Hello", "Hi"],
            ["✗ id", '"1"', "1"],
        ]);
    });

    it("highlights a body according to its content type", () => {
        const markdown = getMarkdown({
            request: {
                headers: { "Content-Type": "application/xml" },
                data: "<a/>",
            },
            response: {
                status: 500,
                headers: { "content-type": "text/plain" },
                data: "failed",
            },
        });

        expect(markdown).toContain("```xml\n<a/>\n```");
        expect(markdown).toContain("```\nfailed\n```");
    });

    it("links the file of a failed script", () => {
        const absolutePath = resolve("collection (1)", "folder", "folder.yml");
        const findScriptErrorSource = jest.fn<ScriptErrorSourceFinder>(() => ({
            level: "folder",
            relativePath: "folder/folder.yml",
            absolutePath,
            line: 12,
        }));

        const markdown = getMarkdown(
            {
                error: "'foo' is not defined",
                testResults: [
                    {
                        status: "fail",
                        description: "Test Script Error",
                        error: "'bar' is not defined",
                        isScriptError: true,
                    },
                ],
                postResponseTestResults: [
                    {
                        status: "fail",
                        description: "Post-Response Script Error",
                        error: "'baz' is not defined",
                        isScriptError: true,
                    },
                ],
            },
            findScriptErrorSource,
        );

        const url = pathToFileURL(absolutePath)
            .toString()
            .replace("(1)", "%281%29");
        const link = `[folder/folder\\.yml](${url}#L12)`;
        expect(markdown).toContain(
            `### Error\n\nPre-request script of the folder: ${link}\n\n\`\`\`\n'foo' is not defined`,
        );
        expect(markdown).toContain(
            `Error**\n\nTest script of the folder: ${link}\n\n\`\`\`\n'bar' is not defined`,
        );
        expect(markdown).toContain(
            `Post-response script of the folder: ${link}`,
        );
        expect(findScriptErrorSource.mock.calls).toEqual([
            ["request.bru", "'foo' is not defined", ScriptType.BeforeRequest],
            ["request.bru", "'baz' is not defined", ScriptType.AfterResponse],
            ["request.bru", "'bar' is not defined", ScriptType.Tests],
        ]);
    });

    it("does not search the script of failed checks that are no script errors", () => {
        const findScriptErrorSource = jest.fn<ScriptErrorSourceFinder>();

        getMarkdown(
            {
                testResults: [
                    { status: "fail", description: "a", error: "failed" },
                ],
            },
            findScriptErrorSource,
        );

        expect(findScriptErrorSource).not.toHaveBeenCalled();
    });

    it("keeps backticks in the values from ending the code formatting", () => {
        const markdown = getMarkdown({
            request: { url: "http://a.test/`x`" },
            error: "first\n```\nlast",
        });

        expect(markdown).toContain("`` http://a.test/`x` ``");
        expect(markdown).toContain("````\nfirst\n```\nlast\n````");
    });
});

function getMarkdown(
    reportData: Omit<ReportedRequestResult, "test">,
    findScriptErrorSource: ScriptErrorSourceFinder = () => undefined,
) {
    const [{ message }] = getTestMessagesForFailedTest(
        { test: { filename: "request.bru" }, ...reportData },
        findScriptErrorSource,
    );

    return (message as MarkdownString).value;
}

function toDiff({ message, expectedOutput, actualOutput }: TestMessage) {
    return [message, expectedOutput, actualOutput];
}
