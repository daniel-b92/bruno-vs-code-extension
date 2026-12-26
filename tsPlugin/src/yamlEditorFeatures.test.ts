import { describe, it, expect } from "@jest/globals";
import * as ts from "typescript/lib/tsserverlibrary";
import { createLanguageServiceWithPlugin, removeCursor } from "./_testingUtils";

// VS Code does not provide these features itself for Yaml files, once the Typescript server returns results for them.
describe("folding and highlighting in Yaml files", () => {
    const collectionFiles = {
        "/collection/opencollection.yml": "opencollection: 1.0.0\n",
    };
    const requestFile = "/collection/request.yml";
    const otherFiles = [
        "/other/config.yml",
        "/other/config.yaml",
        "/other/CITATION.cff",
        "/other/config.YML",
        "/other/Example.YAML-tmLanguage",
    ];
    const config = `server:
  name: alpha
  replicas: 2
client:
  name: alpha
  retries: 3
`;
    const request = `info:
  name: alpha
runtime:
  scripts:
    - type: tests
      code: |-
        /*
        alpha
        */
        const alpha = "alpha";
        if (alpha) {
          alpha.trim();
        }
`;

    describe("folding", () => {
        it.each(otherFiles)("folds `%s` by indentation", (fileName) => {
            expect(getFoldedLines(fileName, config)).toEqual([
                [0, 2],
                [3, 5],
            ]);
        });

        it("folds request files by indentation and keeps the other spans within scripts", () => {
            expect(getFoldedLines(requestFile, request)).toEqual([
                [0, 1],
                [2, 12],
                [3, 12],
                [4, 12],
                [5, 12],
                [10, 11],
                // Spans of the Typescript server for the comment and the block.
                [6, 8],
                [10, 11],
            ]);
        });

        it.each([
            {
                testCase: "empty lines between and behind blocks",
                lines: ["a:", "  b: 1", "", "  c: 2", "", "d:", "  e: 3", ""],
                expected: [
                    [0, 3],
                    [5, 6],
                ],
            },
            {
                testCase: "marked regions",
                lines: ["# region x", "a: 1", "b: 2", "# endregion", "c: 3"],
                expected: [[0, 3]],
            },
            {
                testCase: "a region start without an end",
                lines: ["# region x", "a:", "  b: 1"],
                expected: [[1, 2]],
            },
            {
                testCase: "lines ending with a closing bracket",
                lines: ["a:", "  b: []", "c: 1"],
                expected: [[0, 1]],
            },
            {
                testCase: "Windows line endings",
                lines: ["a:\r", "  b: 1\r", "c:\r", "  d: 2\r"],
                expected: [
                    [0, 1],
                    [2, 3],
                ],
            },
        ])("handles $testCase", ({ lines, expected }) => {
            expect(
                getFoldedLines("/other/config.yml", lines.join("\n")),
            ).toEqual(expected);
        });
    });

    describe("highlighting", () => {
        it.each(otherFiles)(
            "highlights all occurrences of a word in `%s`",
            (fileName) => {
                expect(
                    getHighlightedLines(
                        fileName,
                        config.replace("alpha", "al§pha"),
                    ),
                ).toEqual([1, 4]);
            },
        );

        it("highlights the occurrences in the whole request file for a word outside of scripts", () => {
            expect(
                getHighlightedLines(
                    requestFile,
                    request.replace("alpha", "alpha§"),
                ),
            ).toEqual([1, 7, 9, 9, 10, 11]);
        });

        it("highlights the references of the symbol for a word within a script", () => {
            expect(
                getHighlightedLines(
                    requestFile,
                    request.replace("alpha.trim", "al§pha.trim"),
                ),
            ).toEqual([9, 10, 11]);
        });

        it.each([
            {
                testCase: "only highlights whole words",
                content: "a§b: ab_c\nc: xab\nd: ab-ab.ab",
                expected: ["ab", "ab", "ab", "ab"],
            },
            {
                testCase: "handles numbers with a decimal point",
                content: "a: 1§.5\nb: 1.5\nc: 1.55",
                expected: ["1.5", "1.5"],
            },
            {
                testCase: "provides nothing without a word at the position",
                content: "a:  §  b",
                expected: [],
            },
        ])("$testCase", ({ content: contentWithCursor, expected }) => {
            const { content, position } = removeCursor(contentWithCursor);

            expect(
                getHighlightSpans("/other/config.yml", content, position).map(
                    ({ start, length }) => content.substr(start, length),
                ),
            ).toEqual(expected);
        });
    });

    function createLanguageService(fileName: string, content: string) {
        return createLanguageServiceWithPlugin({
            ...collectionFiles,
            [fileName]: content,
        });
    }

    /** Converts the spans to lines the way the Typescript extension of VS Code does it. */
    function getFoldedLines(fileName: string, content: string) {
        const getLine = (position: number) =>
            content.slice(0, position).split("\n").length - 1;

        return createLanguageService(fileName, content)
            .getOutliningSpans(fileName)
            .map(({ textSpan }) => {
                const end = ts.textSpanEnd(textSpan);
                const startLine = getLine(textSpan.start);
                const endsWithClosingCharacter =
                    content[end - 1] != "\n" &&
                    ["}", "]", ")", "`", ">"].includes(content[end - 1]);

                return [
                    startLine,
                    endsWithClosingCharacter
                        ? Math.max(getLine(end) - 1, startLine)
                        : getLine(end),
                ];
            });
    }

    function getHighlightSpans(
        fileName: string,
        content: string,
        position: number,
    ) {
        return (
            createLanguageService(fileName, content)
                .getDocumentHighlights(fileName, position, [fileName])
                ?.flatMap(({ highlightSpans }) => highlightSpans)
                .map(({ textSpan }) => textSpan) ?? []
        );
    }

    function getHighlightedLines(fileName: string, contentWithCursor: string) {
        const { content, position } = removeCursor(contentWithCursor);

        return getHighlightSpans(fileName, content, position).map(
            ({ start }) => content.slice(0, start).split("\n").length - 1,
        );
    }
});
