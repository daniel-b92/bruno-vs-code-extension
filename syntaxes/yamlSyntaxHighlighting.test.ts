import { describe, it, expect } from "@jest/globals";
import {
    getLanguagesPerLine,
    stubStringScope,
    Token,
    tokenizeYaml,
} from "./_testingUtils/tokenize";

describe("Yaml syntax highlighting", () => {
    describe("scripts", () => {
        it.each(['"', "'", "`"])(
            "highlights variables in bru.interpolate with %s, but not other strings",
            async (quote) => {
                const tokens = await tokenizeInBrunoFile([
                    "runtime:",
                    "  scripts:",
                    "    - type: tests",
                    "      code: |-",
                    `        const url = bru.interpolate(${quote}{{baseUrl}}/users/{{$guid}}${quote});`,
                    `        const other = ${quote}{{ignored}}${quote};`,
                ]);
                const variables = tokens
                    .flat()
                    .filter(({ scopes }) =>
                        scopes.includes("variable.language"),
                    )
                    .map(({ text }) => text);
                expect(variables).toEqual(["{{baseUrl}}", "{{$guid}}"]);
            },
        );

        it.each(["runtime", "request"])(
            "highlights script code in the '%s' section as Javascript",
            async (section) => {
                await expectLanguagesInBrunoFile([
                    ["yaml", `${section}:`],
                    ["yaml", "  scripts:"],
                    ["yaml", "    - type: before-request"],
                    ["yaml", "      code: |-"],
                    ["javascript", '        bru.setVar("a", 1);'],
                    ["javascript", "        const b = 2;"],
                    ["yaml", "    - type: tests"],
                    ["yaml", "      code: eee"],
                ]);
            },
        );

        it("does not let an unclosed string leak beyond the end of the block scalar", async () => {
            await expectLanguagesInBrunoFile([
                ["yaml", "runtime:"],
                ["yaml", "  scripts:"],
                ["yaml", "    - type: before-request"],
                ["yaml", "      code: |"],
                ["javascript", '        const a = "unclosed;'],
                ["", ""],
                ["yaml", "    - type: tests"],
                ["yaml", "      code: |+"],
                ["javascript", "        test();"],
            ]);
        });

        it("does not highlight 'code' fields outside of known sections", async () => {
            await expectLanguagesInBrunoFile([
                ["yaml", "settings:"],
                ["yaml", "  code: |"],
                ["yaml", "    const a = 1;"],
            ]);
        });
    });

    describe("bodies", () => {
        it.each([
            ["json", "json", '{ "foo": "bar" }'],
            ["xml", "xml", "<foo>bar</foo>"],
            ["html", "html", "<p>bar</p>"],
            ["sparql", "sparql", "SELECT ?s WHERE { ?s ?p ?o }"],
        ])(
            "highlights the data of bodies with type '%s' as %s",
            async (type, language, data) => {
                await expectLanguagesInBrunoFile([
                    ["yaml", "http:"],
                    ["yaml", "  method: POST"],
                    ["yaml", "  body:"],
                    ["yaml", `    type: ${type}`],
                    ["yaml", "    data: |-"],
                    [language, `      ${data}`],
                    [language, `      ${data}`],
                    ["yaml", "  auth: inherit"],
                ]);
            },
        );

        it.each(["websocket", "examples"])(
            "highlights bodies in the '%s' section",
            async (section) => {
                await expectLanguagesInBrunoFile([
                    ["yaml", `${section}:`],
                    ["yaml", "  - name: example"],
                    ["yaml", "    body:"],
                    ["yaml", "      type: json"],
                    ["yaml", "      data: |"],
                    ["json", "        {}"],
                ]);
            },
        );

        it("tokenizes sibling fields of the 'type' field as yaml", async () => {
            await expectLanguagesInBrunoFile([
                ["yaml", "examples:"],
                ["yaml", "  - response:"],
                ["yaml", "      body:"],
                ["yaml", "        type: json"],
                ["yaml", "        other: value"],
                ["yaml", "        data: |2-"],
                ["json", '            "unclosed'],
                ["yaml", "        other2: value"],
            ]);
        });

        it("does not guess the language of bodies with type 'text'", async () => {
            await expectLanguagesInBrunoFile([
                ["yaml", "http:"],
                ["yaml", "  body:"],
                ["yaml", "    type: text"],
                ["yaml", "    data: |"],
                ["yaml", "      { not json }"],
            ]);
        });

        it.each(['"text"', "'text'", "text # comment"])(
            "recognizes the body type %s",
            async (typeLine) => {
                await expectLanguagesInBrunoFile([
                    ["yaml", "http:"],
                    ["yaml", "  body:"],
                    ["yaml", `    type: ${typeLine}`],
                    ["yaml", "    data: |"],
                    ["yaml", "      { not json }"],
                ]);
            },
        );

        it.each([
            ["json", "{"],
            ["json", "["],
            ["html", "<!DOCTYPE html>"],
            ["html", "<html>"],
            ["xml", '<?xml version="1.0"?>'],
            ["sparql", "PREFIX foaf: <http://xmlns.com/foaf/0.1/>"],
            ["yaml", "plain text"],
        ])(
            "guesses the language %s for data starting with '%s' if the 'type' field is defined after it",
            async (language, firstLine) => {
                await expectLanguagesInBrunoFile([
                    ["yaml", "http:"],
                    ["yaml", "  body:"],
                    ["yaml", "    data: |"],
                    ["", ""],
                    [language, `      ${firstLine}`],
                    [language, "      {"],
                    ["yaml", "    type: something"],
                ]);
            },
        );

        it("highlights GraphQL queries and variables", async () => {
            await expectLanguagesInBrunoFile([
                ["yaml", "graphql:"],
                ["yaml", "  body:"],
                ["yaml", "    query: |-"],
                ["graphql", "      query { foo }"],
                ["yaml", "    variables: |-"],
                ["json", '      { "a": 1 }'],
            ]);
        });

        it("highlights gRPC messages as JSON", async () => {
            await expectLanguagesInBrunoFile([
                ["yaml", "grpc:"],
                ["yaml", "  message: |"],
                ["json", '    { "a": 1 }'],
                ["yaml", "  other:"],
                ["yaml", "    - name: m"],
                ["yaml", "      message: |"],
                ["json", '        { "a": 1 }'],
            ]);
        });

        it("highlights variable references in JSON bodies", async () => {
            const tokens = await tokenizeYaml(
                [
                    ...brunoFileHeader,
                    "http:",
                    "  body:",
                    "    type: json",
                    "    data: |",
                    '      { "a": {{myVar}} }',
                ].join("\n"),
            );

            expect(
                tokens[brunoFileHeader.length + 4].find(
                    ({ text }) => text == "{{myVar}}",
                )?.scopes,
            ).toContain("variable.language");
        });

        it("does not highlight bodies outside of known sections", async () => {
            await expectLanguagesInBrunoFile([
                ["yaml", "something:"],
                ["yaml", "  body:"],
                ["yaml", "    type: json"],
                ["yaml", "    data: |"],
                ["yaml", "      {}"],
            ]);
        });
    });

    describe("variable references", () => {
        it.each([
            ["text", "Hello {{myVar}}!"],
            ["xml", "<user><id>{{myVar}}</id></user>"],
            ["html", "<p>{{myVar}}</p>"],
            ["sparql", "SELECT ?s WHERE { ?s ?p {{myVar}} }"],
        ])("highlights them in bodies with type '%s'", async (type, data) => {
            expectReference(
                await tokenizeInBrunoFile([
                    "http:",
                    "  body:",
                    `    type: ${type}`,
                    "    data: |-",
                    `      ${data}`,
                ]),
                4,
            );
        });

        it.each([
            ["xml", "<a>{{myVar}}</a>"],
            ["html", "<p>{{myVar}}</p>"],
            ["sparql", "SELECT {{myVar}}"],
            ["text", "plain {{myVar}}"],
        ])(
            "highlights them in bodies with a guessed type (%s)",
            async (_, data) => {
                expectReference(
                    await tokenizeInBrunoFile([
                        "http:",
                        "  body:",
                        "    data: |-",
                        `      ${data}`,
                        "    type: something",
                    ]),
                    3,
                );
            },
        );

        it.each([
            ["an argument", "  user(id: {{myVar}}) { name }"],
            ["a selection set", "  {{myVar}}"],
        ])("highlights them in %s of GraphQL queries", async (_, line) => {
            expectReference(
                await tokenizeInBrunoFile([
                    "graphql:",
                    "  body:",
                    "    query: |-",
                    `    ${line}`,
                ]),
                3,
            );
        });

        it("keeps highlighting the rest of GraphQL queries after a reference", async () => {
            const tokens = await tokenizeInBrunoFile([
                "graphql:",
                "  body:",
                "    query: |-",
                "      query {",
                "        user(id: {{myVar}}) {",
                "          name",
                "        }",
                "      }",
            ]);

            expect(findToken(tokens, 4, ")")?.scopes).toContain(
                "meta.brace.round.directive.graphql",
            );
            expect(findToken(tokens, 5, "name")?.scopes).toContain(
                "variable.graphql",
            );
        });

        it.each([
            ["a plain value", "url: https://a.b/{{myVar}}/users", "{{myVar}}"],
            ["a double-quoted string", 'url: "{{myVar}}/users"', "{{myVar}}"],
            ["a single-quoted string", "url: '{{myVar}}/users'", "{{myVar}}"],
            ["a plain value", "value: Bearer {{myVar}}", "{{myVar}}"],
        ])("highlights them in %s", async (_, line, reference) => {
            const tokens = await tokenizeInBrunoFile(["http:", `  ${line}`]);

            expect(findToken(tokens, 1, reference)?.scopes).toContain(
                "variable.language",
            );
        });

        it("keeps the highlighting of quoted strings", async () => {
            const tokens = await tokenizeInBrunoFile([
                "http:",
                '  url: "{{myVar}}/users"',
            ]);

            expect(findToken(tokens, 1, "/users")?.scopes).toContain(
                "string.quoted.double.yaml",
            );
        });

        it.each([
            [
                "headers",
                [
                    "  headers:",
                    "    - name: Authorization",
                    "      value: Bearer {{myVar}}",
                ],
                2,
            ],
            [
                "params",
                ["  params:", "    - name: q", '      value: "{{myVar}}"'],
                2,
            ],
            [
                "auth",
                ["  auth:", "    type: bearer", "    token: '{{myVar}}'"],
                2,
            ],
            [
                "variables",
                ["  variables:", "    - name: a", "      value: '{{myVar}}'"],
                2,
            ],
        ] as [string, string[], number][])(
            "highlights them in the %s of requests",
            async (_, lines, referenceLine) => {
                const tokens = await tokenizeInBrunoFile(["http:", ...lines]);

                expect(
                    findToken(tokens, referenceLine + 1, "{{myVar}}")?.scopes,
                ).toContain("variable.language");
            },
        );

        it.each(["runtime", "websocket", "grpc", "examples"])(
            "highlights them in the '%s' section",
            async (section) => {
                const tokens = await tokenizeInBrunoFile([
                    `${section}:`,
                    '  value: "{{myVar}}"',
                ]);

                expect(findToken(tokens, 1, "{{myVar}}")?.scopes).toContain(
                    "variable.language",
                );
            },
        );

        it("does not highlight them in map keys", async () => {
            const tokens = await tokenizeInBrunoFile([
                "http:",
                "  a{{myVar}}: b",
            ]);

            expect(tokens[brunoFileHeader.length + 1].length).toBeGreaterThan(
                0,
            );
            tokens[brunoFileHeader.length + 1].forEach(({ scopes }) =>
                expect(scopes).not.toContain("variable.language"),
            );
        });

        it.each([
            [
                "script code",
                [
                    "runtime:",
                    "  scripts:",
                    "    - code: |",
                    '        "{{myVar}}"',
                ],
            ],
            ["docs", ["docs: |", "  # {{myVar}}"]],
            ["docs content", ["docs:", "  content: |", "    {{myVar}}"]],
            ["app code", ["app:", "  code: |", "    <p>{{myVar}}</p>"]],
            ["info", ["info:", '  name: "{{myVar}}"']],
        ])("does not highlight them in %s", async (_, lines) => {
            const tokens = await tokenizeInBrunoFile(lines);

            tokens
                .slice(brunoFileHeader.length)
                .flat()
                .forEach(({ scopes }) =>
                    expect(scopes).not.toContain("variable.language"),
                );
        });
    });

    describe("docs", () => {
        it("highlights top-level docs as Markdown", async () => {
            await expectLanguagesInBrunoFile([
                ["yaml", "docs: |"],
                ["markdown", "  # Heading"],
                ["markdown", "  text"],
                ["yaml", "settings:"],
            ]);
        });

        it("highlights the content of docs sections as Markdown", async () => {
            await expectLanguagesInBrunoFile([
                ["yaml", "docs:"],
                ["yaml", "  content: |-"],
                ["markdown", "    # Heading"],
                ["yaml", "  type: text/markdown"],
            ]);
        });
    });

    describe("app code", () => {
        it("highlights the top-level code of app files as HTML", async () => {
            await expectLanguages([
                ["yaml", "info:"],
                ["yaml", "  type: app"],
                ["yaml", "code: |"],
                ["html", '  <div class="a">'],
            ]);
        });

        it("highlights the code in the 'app' section of request files as HTML", async () => {
            await expectLanguagesInBrunoFile([
                ["yaml", "app:"],
                ["yaml", "  code: |"],
                ["html", '    <div class="a">'],
                ["yaml", "  other: value"],
            ]);
        });
    });

    describe("files that are not Bruno files", () => {
        it.each([
            ["a different key", "name: something"],
            ["a comment", "# info:"],
            ["an indented key", "  info:"],
            ["a key starting with 'info'", "information:"],
        ])(
            "does not highlight any sections if the first line is %s",
            async (_, firstLine) => {
                await expectLanguages([
                    ["yaml", firstLine],
                    ["yaml", "docs: |"],
                    ["yaml", "  # Heading"],
                    ["yaml", "code: |"],
                    ["yaml", '  <div class="a">'],
                    ["yaml", "runtime:"],
                    ["yaml", "  scripts:"],
                    ["yaml", "    - type: tests"],
                    ["yaml", "      code: |"],
                    ["yaml", "        test();"],
                    ["yaml", "http:"],
                    ["yaml", "  body:"],
                    ["yaml", "    type: json"],
                    ["yaml", "    data: |"],
                    ["yaml", "      {}"],
                ]);
            },
        );

        it("does not highlight any sections if the 'info' key is not in the first line", async () => {
            await expectLanguages([
                ["yaml", "name: something"],
                ["yaml", "info:"],
                ["yaml", "  type: app"],
                ["yaml", "code: |"],
                ["yaml", '  <div class="a">'],
            ]);
        });
    });

    it("highlights sections in collection files (starting with 'opencollection')", async () => {
        await expectLanguages([
            ["yaml", "opencollection: 1.0.0"],
            ["yaml", "request:"],
            ["yaml", "  scripts:"],
            ["yaml", "    - type: before-request"],
            ["yaml", "      code: |"],
            ["javascript", "        a();"],
            ["yaml", "docs:"],
            ["yaml", "  content: |"],
            ["markdown", "    # Heading"],
        ]);
    });

    it("uses stub grammars that tokenize strings", async () => {
        const tokens = await tokenizeYaml(
            [...brunoFileHeader, "grpc:", "  message: |", '    "a"'].join("\n"),
        );

        expect(tokens[brunoFileHeader.length + 2][0].scopes).toContain(
            stubStringScope,
        );
    });
});

/** The first lines of a Bruno request file (Bruno yaml files are only highlighted if they start with one of the known keys). */
const brunoFileHeader = ["info:", "  type: http"];

async function tokenizeInBrunoFile(lines: string[]) {
    return tokenizeYaml([...brunoFileHeader, ...lines].join("\n"));
}

/** Finds the token with the given text in the given line (relative to the end of the {@link brunoFileHeader}). */
function findToken(tokens: Token[][], line: number, text: string) {
    return tokens[brunoFileHeader.length + line].find(
        (token) => token.text == text,
    );
}

function expectReference(tokens: Token[][], line: number) {
    expect(findToken(tokens, line, "{{myVar}}")?.scopes).toContain(
        "variable.language",
    );
}

/**
 * Like {@link expectLanguages}, but prepends the {@link brunoFileHeader} to the given lines.
 */
async function expectLanguagesInBrunoFile(lines: [string, string][]) {
    await expectLanguages([
        ...brunoFileHeader.map((line): [string, string] => ["yaml", line]),
        ...lines,
    ]);
}

/**
 * Checks the language of the tokens in each line.
 * @param lines The expected language (as returned by {@link getLanguagesPerLine}) and the content of each line.
 */
async function expectLanguages(lines: [string, string][]) {
    const content = lines.map(([, line]) => line).join("\n");

    expect(await getLanguagesPerLine(content)).toEqual(
        lines.map(([language]) => language),
    );
}
