import { describe, it, expect } from "@jest/globals";
import { MarkdownString, TestMessage } from "vscode";
import { resolve } from "path";
import { pathToFileURL } from "url";
import { ScriptType } from "@global_shared";
import { getTestMessagesForFailedTest } from "./getTestMessagesForFailedTest";
import { ReportedRequestResult } from "./jsonReportParser";
import { createFakeScriptSourceFinder } from "../../../_testingUtils";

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
            createFakeScriptSourceFinder(),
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

    it("does not compare the values of negated checks", () => {
        const messages = getTestMessagesForFailedTest(
            {
                test: { filename: "request.bru" },
                testResults: [
                    {
                        status: "fail",
                        description: "not equal",
                        error: "expected 200 to not equal 200",
                        expected: 200,
                        actual: 200,
                    },
                    {
                        status: "fail",
                        description: "not eql",
                        error: "expected { a: 1 } to not deeply equal { a: 1 }",
                        expected: { a: 1 },
                        actual: { a: 1 },
                    },
                    {
                        status: "fail",
                        description: "not one of",
                        error: "expected 400 to not be one of [ 400, 500 ]",
                        expected: [400, 500],
                        actual: 400,
                    },
                ],
            },
            createFakeScriptSourceFinder(),
        );

        expect(messages).toHaveLength(1);
        expect((messages[0].message as MarkdownString).value).not.toContain(
            "expected: ",
        );
    });

    it("shortens long contents, so that they don't hide the sections after them", () => {
        const long = "a".repeat(200_000);
        const messages = getTestMessagesForFailedTest(
            {
                test: { filename: "request.bru" },
                error: long,
                testResults: [
                    {
                        status: "fail",
                        description: "first",
                        error: long,
                        expected: "b",
                        actual: long,
                    },
                    { status: "fail", description: "second" },
                ],
                request: { data: long },
                response: { status: 500, data: { value: long } },
            },
            createFakeScriptSourceFinder(),
        );

        const { value } = messages[0].message as MarkdownString;
        // The limit of VS Code for Markdown
        expect(value.length).toBeLessThan(100_000);
        expect(value).toContain("**✗ second**");
        expect(value).toContain("### Response\n\n500");
        expect(
            value.match(/a\n… \(shortened, \d+ more characters\)\n/g),
        ).toHaveLength(5);
        // The diff still contains the complete value.
        expect(messages.slice(1).map(toDiff)).toEqual([["✗ first", "b", long]]);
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

    it("links the files of failed scripts and shared tests", () => {
        const absolutePath = resolve("collection (1)", "folder", "folder.yml");
        const source = {
            level: "folder" as const,
            relativePath: "folder/folder.yml",
            absolutePath,
            line: 12,
        };
        const finder = createFakeScriptSourceFinder(source);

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
                    { status: "fail", description: "has_id", error: "no id" },
                ],
            },
            finder,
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
            `**✗ has\\_id \\(post\\-response\\)**\n\nPost-response script of the folder: ${link}\n\n\`\`\`\nno id`,
        );
        expect(finder.findSourceOfScriptError.mock.calls).toEqual([
            ["request.bru", "'foo' is not defined", ScriptType.BeforeRequest],
            ["request.bru", "'bar' is not defined", ScriptType.Tests],
        ]);
        expect(finder.findSharedSourceOfTest.mock.calls).toEqual([
            ["request.bru", "has_id", ScriptType.AfterResponse],
        ]);
    });

    it("does not link a shared test, if several tests with the same name have been executed", () => {
        const finder = createFakeScriptSourceFinder({
            level: "collection",
            relativePath: "opencollection.yml",
            absolutePath: resolve("opencollection.yml"),
        });

        const markdown = getMarkdown(
            {
                testResults: [
                    { status: "fail", description: "status is 200" },
                    { status: "pass", description: "status is 200" },
                ],
            },
            finder,
        );

        expect(markdown).not.toContain("script of the collection");
    });

    it("links a shared test, if only another script type has a test with the same name", () => {
        const finder = createFakeScriptSourceFinder({
            level: "collection",
            relativePath: "opencollection.yml",
            absolutePath: resolve("opencollection.yml"),
        });

        const markdown = getMarkdown(
            {
                testResults: [{ status: "fail", description: "status is 200" }],
                postResponseTestResults: [
                    { status: "pass", description: "status is 200" },
                ],
            },
            finder,
        );

        expect(markdown).toContain("Test script of the collection");
    });

    it("does not search the source of failed assertions", () => {
        const finder = createFakeScriptSourceFinder();

        getMarkdown(
            { assertionResults: [{ status: "fail", error: "failed" }] },
            finder,
        );

        expect(finder.findSourceOfScriptError).not.toHaveBeenCalled();
        expect(finder.findSharedSourceOfTest).not.toHaveBeenCalled();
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
    finder = createFakeScriptSourceFinder(),
) {
    const [{ message }] = getTestMessagesForFailedTest(
        { test: { filename: "request.bru" }, ...reportData },
        finder,
    );

    return (message as MarkdownString).value;
}

function toDiff({ message, expectedOutput, actualOutput }: TestMessage) {
    return [message, expectedOutput, actualOutput];
}
