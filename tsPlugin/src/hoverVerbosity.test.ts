import { describe, it, expect } from "@jest/globals";
import * as ts from "typescript/lib/tsserverlibrary";
import { createLanguageServiceWithPlugin, removeCursor } from "./_testingUtils";

describe("expandable hovers (verbosityLevel)", () => {
    it("expands hovers in .bru code blocks when verbosityLevel is increased", () => {
        const file = "/collection/requests/request.bru";
        const { content, position } = removeCursor(
            `meta {
  name: request
  type: http
  seq: 1
}

get {
  url: https://example.com
  body: none
  auth: none
}

script:pre-request {
  /** @typedef {{ one: number }} Foo */
  /** @type {Foo} */
  const §x = { one: 1 };
}
`,
        );

        assertHoverExpands(
            {
                "/collection/bruno.json": '{ "type": "collection" }',
                [file]: content,
            },
            file,
            position,
        );
    });

    it("expands hovers in .yml code blocks when verbosityLevel is increased", () => {
        const file = "/collection/requests/request.yml";
        const { content, position } = removeCursor(
            `info:
  name: request
  type: http
runtime:
  scripts:
    - type: before-request
      code: |-
        /** @typedef {{ one: number }} Foo */
        /** @type {Foo} */
        const §x = { one: 1 };
`,
        );

        assertHoverExpands(
            {
                "/collection/opencollection.yml": "opencollection: 1.0.0\n",
                [file]: content,
            },
            file,
            position,
        );
    });

    it("expands hovers in normal TypeScript files when verbosityLevel is increased", () => {
        const file = "/project/index.ts";
        const { content, position } = removeCursor(
            `interface Foo {
    one: number;
}
const §x: Foo = { one: 1 };
`,
        );

        assertHoverExpands({ [file]: content }, file, position);
    });
});

type QuickInfoWithVerbosity = ts.QuickInfo & {
    canIncreaseVerbosityLevel?: boolean;
};

type GetQuickInfoWithVerbosity = (
    fileName: string,
    position: number,
    maximumLength?: number,
    verbosityLevel?: number,
) => QuickInfoWithVerbosity | undefined;

function assertHoverExpands(
    files: Record<string, string>,
    fileName: string,
    position: number,
) {
    const languageService = createLanguageServiceWithPlugin(files);

    try {
        const collapsed = getHoverWithVerbosity(
            languageService,
            fileName,
            position,
            0,
        );
        const expanded = getHoverWithVerbosity(
            languageService,
            fileName,
            position,
            1,
        );

        expect(collapsed.display).toContain("const x: Foo");
        expect(collapsed.canIncreaseVerbosityLevel).toBe(true);
        expect(expanded.display).toContain("one: number");
    } finally {
        languageService.dispose();
    }
}

function getHoverWithVerbosity(
    languageService: ts.LanguageService,
    fileName: string,
    position: number,
    verbosityLevel: number,
) {
    const quickInfo = (
        languageService.getQuickInfoAtPosition as GetQuickInfoWithVerbosity
    )(fileName, position, undefined, verbosityLevel);

    return {
        canIncreaseVerbosityLevel: quickInfo?.canIncreaseVerbosityLevel,
        display:
            quickInfo?.displayParts?.map(({ text }) => text).join("") ?? "",
    };
}
