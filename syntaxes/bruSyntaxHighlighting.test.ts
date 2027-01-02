import { describe, it, expect } from "@jest/globals";
import { readFileSync } from "fs";
import { join } from "path";
import { AssertionOperator } from "../shared/languageUtils/shared/assertions/assertionConstants";
import { tokenizeBru } from "./_testingUtils/tokenize";

describe("Bru syntax highlighting", () => {
    describe("variable references in bru.interpolate calls", () => {
        it.each([
            ["script:pre-request", '"'],
            ["script:post-response", "'"],
            ["tests", "`"],
        ])(
            "highlights variable references inside %s with %s",
            async (block, quote) => {
                const tokens = await tokenizeBru(
                    [
                        `${block} {`,
                        `  const url = bru.interpolate(${quote}{{baseUrl}}/users/{{$guid}}${quote});`,
                        `  const other = ${quote}{{ignored}}${quote};`,
                        "}",
                    ].join("\n"),
                );
                const variables = tokens
                    .flat()
                    .filter(({ scopes }) =>
                        scopes.includes("variable.language"),
                    )
                    .map(({ text }) => text);
                expect(variables).toEqual(["{{baseUrl}}", "{{$guid}}"]);
            },
        );

        it("does not extend highlighting past an incomplete call or string", async () => {
            const tokens = await tokenizeBru(
                [
                    "tests {",
                    '  bru.interpolate("{{first}}";',
                    '  const other = "{{ignored}}";',
                    '  bru.interpolate("{{incomplete" + "value}}");',
                    "}",
                ].join("\n"),
            );
            expect(
                tokens
                    .flat()
                    .filter(({ scopes }) =>
                        scopes.includes("variable.language"),
                    )
                    .map(({ text }) => text),
            ).toEqual(["{{first}}"]);
        });

        it("does not highlight braces in arguments to other functions", async () => {
            const tokens = await tokenizeBru(
                'tests {\n  other.interpolate("{{ignored}}");\n}',
            );
            expect(
                tokens
                    .flat()
                    .some(({ scopes }) => scopes.includes("variable.language")),
            ).toBe(false);
        });
    });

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

        it("highlights one-character keys in dictionary fields", async () => {
            const cases: Array<{
                lines: string[];
                keyLine: number;
                valueLine: number;
            }> = [
                {
                    lines: ["headers {", "  a: {{myVar}}", "}"],
                    keyLine: 1,
                    valueLine: 1,
                },
                {
                    lines: [
                        "headers {",
                        "  a: '''",
                        "    {{myVar}}",
                        "  '''",
                        "}",
                    ],
                    keyLine: 1,
                    valueLine: 2,
                },
                {
                    lines: ["headers {", "  a: [", "    {{myVar}}", "  ]", "}"],
                    keyLine: 1,
                    valueLine: 2,
                },
            ];

            for (const { lines, keyLine, valueLine } of cases) {
                expect(await getScopesOfToken(lines, keyLine, "a")).toContain(
                    "entity.name.tag.bru",
                );
                const valueScopes = await getScopesOfToken(
                    lines,
                    valueLine,
                    "{{myVar}}",
                );
                expect(valueScopes).toContain("string.bru");
                expect(valueScopes).toContain("variable.language");
            }
        });

        it("highlights a one-character disabled key as a comment", async () => {
            const tokens = await getTokensOfLine(
                ["headers {", "  ~a: {{myVar}}", "}"],
                1,
            );

            expect(tokens.length).toBeGreaterThan(0);
            tokens.forEach(({ scopes }) => {
                expect(scopes).toContain("comment.line.bru");
                expect(scopes).not.toContain("variable.language");
            });
        });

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
            const tokens = await getTokensOfLine(
                ["headers {", "  ~token: {{myVar}}", "}"],
                1,
            );

            expect(tokens.length).toBeGreaterThan(0);
            tokens.forEach(({ scopes }) => {
                expect(scopes).toContain("comment.line.bru");
                expect(scopes).not.toContain("variable.language");
            });
        });

        it("ends a variable reference at the first closing braces", async () => {
            const lines = ["headers {", "  token: {{myVar}} }} x", "}"];

            expect(await getScopesOfToken(lines, 1, "{{myVar}}")).toContain(
                "variable.language",
            );
            expect(await getScopesOfToken(lines, 1, "}} x")).not.toContain(
                "variable.language",
            );
        });
    });

    describe("variable references in other bodies", () => {
        it.each([
            ["body:text", "Hello {{myVar}}!", "{{myVar}}"],
            ["body:xml", "<a>{{myVar}}</a>", "{{myVar}}"],
            ["body:sparql", "SELECT * WHERE { ?s ?p {{myVar}} }", "{{myVar}}"],
        ])(
            "highlights variable references in '%s' blocks",
            async (block, content, text) => {
                const scopes = await getScopesOfToken(
                    [`${block} {`, `  ${content}`, "}"],
                    1,
                    text,
                );

                expect(scopes).toContain("variable.language");
            },
        );

        it("highlights variable references in `body:text` blocks like strings otherwise", async () => {
            const scopes = await getScopesOfToken(
                ["body:text {", "  Hello {{myVar}}!", "}"],
                1,
                "Hello",
            );

            expect(scopes).toContain("string.bru");
            expect(scopes).not.toContain("variable.language");
        });

        it.each([
            ["an argument", "  user(id: {{myVar}}) { name }"],
            ["an argument without a space", "  user(id:{{myVar}}) { name }"],
            ["a string", '  user(name: "a {{myVar}}") { name }'],
            ["a directive", "  user @include(if: {{myVar}}) { name }"],
            ["a selection set", "  {{myVar}}"],
        ])(
            "highlights variable references in '%s' of 'body:graphql' blocks",
            async (_, line) => {
                const scopes = await getScopesOfToken(
                    ["body:graphql {", "  query {", line, "  }", "}"],
                    2,
                    "{{myVar}}",
                );

                expect(scopes).toContain("variable.language");
            },
        );

        it("highlights variable references in the default values of GraphQL variables", async () => {
            const scopes = await getScopesOfToken(
                [
                    "body:graphql {",
                    "  query Q($a: String = {{myVar}}) {",
                    "x }",
                    "}",
                ],
                1,
                "{{myVar}}",
            );

            expect(scopes).toContain("variable.language");
        });

        it("keeps highlighting the rest of 'body:graphql' blocks after a variable reference", async () => {
            const lines = [
                "body:graphql {",
                "  query {",
                "    user(id: {{myVar}}) {",
                "      name",
                "    }",
                "  }",
                "}",
            ];

            expect(await getScopesOfToken(lines, 2, ")")).toContain(
                "meta.brace.round.directive.graphql",
            );
            expect(await getScopesOfToken(lines, 3, "name")).toContain(
                "variable.graphql",
            );
        });

        it("does not highlight variable references in 'docs' blocks", async () => {
            const tokens = await getTokensOfLine(
                ["docs {", "  Use {{myVar}} here", "}"],
                1,
            );

            expect(tokens.length).toBeGreaterThan(0);
            tokens.forEach(({ scopes }) =>
                expect(scopes).not.toContain("variable.language"),
            );
        });

        it("highlights variable references in 'example' blocks", async () => {
            const scopes = await getScopesOfToken(
                ["example {", "  Use {{myVar}} here", "}"],
                1,
                "{{myVar}}",
            );

            expect(scopes).toContain("variable.language");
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

    it("does not include a directly following closing brace in a variable reference in JSON bodies", async () => {
        const lines = ["body:json {", '  {"a": {{myVar}}}', "}"];

        expect(await getScopesOfToken(lines, 1, "{{myVar}}")).toContain(
            "variable.language",
        );
        expect(await getScopesOfToken(lines, 1, "}")).not.toContain(
            "variable.language",
        );
    });

    describe("descriptions in dictionary blocks", () => {
        it.each([
            "@description('https://example.com/first')",
            '@description("see: docs")',
        ])("highlights '%s' as a description, not as a field", async (line) => {
            const tokens = await getTokensOfLine(
                ["vars {", `  ${line}`, "  first: 1", "}"],
                1,
            );

            expect(
                tokens.find(({ text }) => text == "@description")?.scopes,
            ).toContain("keyword.control.bru");
            tokens.forEach(({ scopes }) => {
                expect(scopes).not.toContain("entity.name.tag.bru");
            });
        });

        it.each([
            "'''see docs'''",
            "'''it's here: https://example.com'''",
            "''''''",
        ])(
            "highlights a triple-quoted single-line description '%s' without swallowing later fields",
            async (description) => {
                const lines = [
                    "vars {",
                    `  @description(${description})`,
                    "  first: 1",
                    "  second: 2",
                    "}",
                    "headers {",
                    "  Content-Type: application/json",
                    "}",
                ];

                expect(
                    await getScopesOfToken(lines, 1, "@description"),
                ).toContain("keyword.control.bru");
                expect(await getScopesOfToken(lines, 1, description)).toContain(
                    "string.bru",
                );
                for (const [line, key] of [
                    [2, "first"],
                    [3, "second"],
                    [6, "Content-Type"],
                ] as const) {
                    const scopes = await getScopesOfToken(lines, line, key);
                    expect(scopes).toContain("entity.name.tag.bru");
                    expect(scopes).not.toContain("string.bru");
                }
            },
        );

        it("highlights a multiline description with a colon in its opening line as a description", async () => {
            const lines = [
                "vars {",
                "  @description('''see: docs",
                "  more text",
                "  ''')",
                "  first: 1",
                "}",
            ];

            expect(await getScopesOfToken(lines, 1, "@description")).toContain(
                "keyword.control.bru",
            );
            expect(await getScopesOfToken(lines, 4, "first")).toContain(
                "entity.name.tag.bru",
            );
        });
    });

    describe("multiline dictionary values at block boundaries", () => {
        it.each([
            ["description", "  @description('''", "string.bru"],
            ["field", "  key: '''", "string.bru"],
            ["disabled field", "  ~key: '''", "comment.block.bru"],
        ])(
            "recovers highlighting after an unclosed multiline %s",
            async (_, openingLine, valueScope) => {
                const lines = [
                    "vars:pre-request {",
                    openingLine,
                    "    text",
                    "}",
                    "",
                    "headers {",
                    "  header: value",
                    "}",
                ];

                expect(await getScopesOfToken(lines, 2, "text")).toContain(
                    valueScope,
                );
                expect(await getScopesOfToken(lines, 3, "}")).not.toContain(
                    valueScope,
                );
                expect(await getScopesOfToken(lines, 5, "headers {")).toContain(
                    "keyword.bru",
                );
                expect(await getScopesOfToken(lines, 6, "header")).toContain(
                    "entity.name.tag.bru",
                );
            },
        );

        it.each([
            ["description", "  @description('''", "  ''')", "string.bru"],
            ["field", "  key: '''", "  '''", "string.bru"],
            ["disabled field", "  ~key: '''", "  '''", "comment.block.bru"],
        ])(
            "preserves highlighting for a closed multiline %s",
            async (_, openingLine, closingLine, valueScope) => {
                const lines = [
                    "vars:pre-request {",
                    openingLine,
                    "    }",
                    "    text",
                    closingLine,
                    "  next: value",
                    "}",
                    "headers {",
                    "  header: value",
                    "}",
                ];

                expect(await getScopesOfToken(lines, 2, "}")).toContain(
                    valueScope,
                );
                expect(await getScopesOfToken(lines, 3, "text")).toContain(
                    valueScope,
                );
                expect(await getScopesOfToken(lines, 4, "'''")).toContain(
                    valueScope,
                );
                expect(await getScopesOfToken(lines, 5, "next")).toContain(
                    "entity.name.tag.bru",
                );
                expect(await getScopesOfToken(lines, 7, "headers {")).toContain(
                    "keyword.bru",
                );
            },
        );
    });

    describe("secret variables in `vars:secret` blocks", () => {
        it.each(["a", "ab", "my secret"])(
            "highlights the name '%s' as a tag",
            async (name) => {
                const scopes = await getScopesOfToken(
                    ["vars:secret [", `  ${name},`, "]"],
                    1,
                    name,
                );

                expect(scopes).toContain("entity.name.tag.bru");
            },
        );

        it("highlights a one-character name without a trailing comma", async () => {
            const scopes = await getScopesOfToken(
                ["vars:secret [", "  a", "]"],
                1,
                "a",
            );

            expect(scopes).toContain("entity.name.tag.bru");
        });

        it("highlights a one-character disabled name as a comment", async () => {
            const tokens = await getTokensOfLine(
                ["vars:secret [", "  ~a,", "]"],
                1,
            );

            expect(tokens.length).toBeGreaterThan(0);
            tokens.forEach(({ scopes }) => {
                expect(scopes).toContain("comment.line.bru");
            });
        });
    });

    describe("assertions in assert blocks", () => {
        const operatorScope = "keyword.operator.wordlike.bru";

        it("highlights the operator separately from the expression and the operand", async () => {
            const lines = ["assert {", "  res.status: eq 200", "}"];

            expect(await getScopesOfToken(lines, 1, "res.status")).toContain(
                "entity.name.tag.bru",
            );
            expect(await getScopesOfToken(lines, 1, "eq")).toContain(
                operatorScope,
            );
            const operandScopes = await getScopesOfToken(lines, 1, "200");
            expect(operandScopes).toContain("string.bru");
            expect(operandScopes).not.toContain(operatorScope);
        });

        it.each(Object.values(AssertionOperator))(
            "highlights the operator '%s'",
            async (operator) => {
                const scopes = await getScopesOfToken(
                    ["assert {", `  res.body: ${operator} 1`, "}"],
                    1,
                    operator,
                );

                expect(scopes).toContain(operatorScope);
            },
        );

        it("lists exactly the operators of the 'AssertionOperator' enum in the grammar", () => {
            const grammar = JSON.parse(
                readFileSync(join(__dirname, "bru.tmLanguage.json"), "utf-8"),
            ) as {
                repository: {
                    "assert-block": { patterns: { match?: string }[] };
                };
            };
            const pattern = grammar.repository["assert-block"].patterns.find(
                ({ match }) => match,
            )?.match;
            const alternation = /\(((?:\w+\|)+\w+)\)\(\?=/.exec(
                pattern ?? "",
            )?.[1];

            expect(alternation?.split("|").sort()).toEqual(
                Object.values(AssertionOperator).sort(),
            );
        });

        it("highlights a unary operator without a value", async () => {
            const tokens = await getTokensOfLine(
                ["assert {", "  res.body: isJson", "}"],
                1,
            );

            expect(
                tokens.find(({ text }) => text == "isJson")?.scopes,
            ).toContain(operatorScope);
            expect(
                tokens.some(({ scopes }) => scopes.includes("string.bru")),
            ).toBe(false);
        });

        it("highlights variable references in the operand", async () => {
            const scopes = await getScopesOfToken(
                ["assert {", "  res.body.id: eq {{expectedId}}", "}"],
                1,
                "{{expectedId}}",
            );

            expect(scopes).toContain("variable.language");
            expect(scopes).toContain("string.bru");
        });

        it("keeps spaces within the operand", async () => {
            const scopes = await getScopesOfToken(
                ["assert {", "  res.body.name: eq hello big world", "}"],
                1,
                "hello big world",
            );

            expect(scopes).toContain("string.bru");
        });

        it("highlights a value without a known operator as a whole string", async () => {
            const tokens = await getTokensOfLine(
                ["assert {", "  res.status: 200", "}"],
                1,
            );

            expect(
                tokens.find(({ text }) => text.trim() == "200")?.scopes,
            ).toContain("string.bru");
            expect(
                tokens.some(({ scopes }) => scopes.includes(operatorScope)),
            ).toBe(false);
        });

        it("does not highlight an operator that is only the beginning of a word", async () => {
            const tokens = await getTokensOfLine(
                ["assert {", "  res.body: equal 5", "}"],
                1,
            );

            expect(
                tokens.some(({ scopes }) => scopes.includes(operatorScope)),
            ).toBe(false);
        });

        it("does not highlight an operator that is separated by a tab from its operand (Bruno only splits at spaces)", async () => {
            const tokens = await getTokensOfLine(
                ["assert {", "  res.body: eq\t5", "}"],
                1,
            );

            expect(
                tokens.some(({ scopes }) => scopes.includes(operatorScope)),
            ).toBe(false);
        });

        it("highlights disabled assertions as comments", async () => {
            const tokens = await getTokensOfLine(
                ["assert {", "  ~res.status: eq 200", "}"],
                1,
            );

            expect(tokens.length).toBeGreaterThan(0);
            tokens.forEach(({ scopes }) => {
                expect(scopes).toContain("comment.line.bru");
                expect(scopes).not.toContain(operatorScope);
            });
        });

        it("highlights the lines after an assertion normally", async () => {
            const lines = [
                "assert {",
                "  res.status: eq 200",
                "  res.body: isJson",
                "}",
                "",
                "headers {",
                "  eq: eq",
                "}",
            ];

            expect(await getScopesOfToken(lines, 2, "isJson")).toContain(
                operatorScope,
            );
            // Outside of the assert block, values are not treated as operators.
            expect(await getScopesOfToken(lines, 6, "eq")).not.toContain(
                operatorScope,
            );
        });

        it("does not highlight operators in other dictionary blocks", async () => {
            const scopes = await getScopesOfToken(
                ["headers {", "  res.status: eq 200", "}"],
                1,
                "eq 200",
            );

            expect(scopes).toContain("string.bru");
            expect(scopes).not.toContain(operatorScope);
        });
    });
});

async function getTokensOfLine(lines: string[], lineIndex: number) {
    return (await tokenizeBru(lines.join("\n")))[lineIndex];
}

async function getScopesOfToken(
    lines: string[],
    lineIndex: number,
    text: string,
) {
    const token = (await getTokensOfLine(lines, lineIndex)).find(
        (token) => token.text.trim() == text,
    );

    if (!token) {
        throw new Error(`No token '${text}' found in line ${lineIndex}.`);
    }
    return token.scopes;
}
