import { describe, it, expect } from "@jest/globals";
import { getTestMessageForFailedTest } from "./getTestMessageForFailedTest";

const divider = "---------------------------------------------";

describe("getTestMessageForFailedTest", () => {
    it("lists all sections of the report", () => {
        const { message } = getTestMessageForFailedTest(
            {
                testResults: [
                    { description: "first", status: "fail" },
                    { description: "second", status: "pass" },
                ],
                assertionResults: [{ lhsExpr: "res.status", status: "fail" }],
                error: "Something failed",
                request: { method: "GET" },
                response: { status: 404 },
            },
            "\r\n",
        );

        expect(message).toBe(
            toLines([
                divider,
                "testResults:",
                "description: first",
                "status: fail",
                "description: second",
                "status: pass",
                divider,
                "assertionResults:",
                "lhsExpr: res.status",
                "status: fail",
                divider,
                "error: Something failed",
                divider,
                "request:",
                "method: GET",
                divider,
                "response:",
                "status: 404",
                divider,
            ]),
        );
    });

    it("leaves out empty sections", () => {
        const { message } = getTestMessageForFailedTest(
            {
                testResults: [],
                assertionResults: [],
                request: { method: "GET" },
                response: { status: 200 },
            },
            "\r\n",
        );

        expect(message).toBe(
            toLines([
                "request:",
                "method: GET",
                divider,
                "response:",
                "status: 200",
                divider,
            ]),
        );
    });

    it("formats nested values as JSON and uses the given line break for all lines", () => {
        const { message } = getTestMessageForFailedTest(
            {
                testResults: [],
                assertionResults: [],
                request: { headers: { accept: "*/*" } },
                response: { data: "first\nsecond" },
            },
            "\r\n",
        );

        expect(message).toBe(
            toLines([
                "request:",
                "headers: {",
                '  "accept": "*/*"',
                "}",
                divider,
                "response:",
                "data: first",
                "second",
                divider,
            ]),
        );
    });
});

function toLines(lines: string[]) {
    return lines.map((line) => `${line}\r\n`).join("");
}
