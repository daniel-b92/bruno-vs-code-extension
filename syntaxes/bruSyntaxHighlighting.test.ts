import { describe, it, expect } from "@jest/globals";
import { tokenizeBru } from "./_testingUtils/tokenize";

describe("Bru syntax highlighting", () => {
    describe("variable references in dictionary blocks", () => {
        it.each([
            "headers",
            "vars:pre-request",
            "auth:bearer",
            "body:form-urlencoded",
        ])(
            "highlights variable references in single line values of '%s' blocks",
            async (block) => {
                const scopes = await getScopesOfToken(
                    [`${block} {`, "  token: Bearer {{myVar}}", "}"],
                    1,
                    "{{myVar}}",
                );

                expect(scopes).toContain("variable.language");
                expect(scopes).toContain("string.bru");
            },
        );

        it("keeps the rest of the value highlighted as string", async () => {
            const scopes = await getScopesOfToken(
                ["headers {", "  token: Bearer {{myVar}}", "}"],
                1,
                "Bearer",
            );

            expect(scopes).toContain("string.bru");
            expect(scopes).not.toContain("variable.language");
        });

        it("highlights variable references in multiline values", async () => {
            const scopes = await getScopesOfToken(
                [
                    "vars:pre-request {",
                    "  key: '''",
                    "    x {{myVar}} y",
                    "  '''",
                    "}",
                ],
                2,
                "{{myVar}}",
            );

            expect(scopes).toContain("variable.language");
        });

        it("highlights variable references in array values", async () => {
            const scopes = await getScopesOfToken(
                ["params:query {", "  key: [", "    {{myVar}}", "  ]", "}"],
                2,
                "{{myVar}}",
            );

            expect(scopes).toContain("variable.language");
        });

        it("does not highlight variable references in disabled fields", async () => {
            const scopes = await getScopesOfToken(
                ["headers {", "  ~token: {{myVar}}", "}"],
                1,
                undefined,
            );

            expect(scopes).toContain("comment.line.bru");
            expect(scopes).not.toContain("variable.language");
        });
    });

    it("still highlights variable references in JSON bodies", async () => {
        const scopes = await getScopesOfToken(
            ["body:json {", '  { "a": {{myVar}} }', "}"],
            1,
            "{{myVar}}",
        );

        expect(scopes).toContain("variable.language");
    });
});

/** @param text If undefined, the scopes of the first token of the line are returned. */
async function getScopesOfToken(
    lines: string[],
    lineIndex: number,
    text: string | undefined,
) {
    const tokens = (await tokenizeBru(lines.join("\n")))[lineIndex];
    const token =
        text === undefined
            ? tokens[0]
            : (tokens.find((token) => token.text.trim() == text) ??
              tokens.find((token) => token.text.includes(text)));

    if (!token) {
        throw new Error(`No token found in line ${lineIndex}.`);
    }
    return token.scopes;
}
