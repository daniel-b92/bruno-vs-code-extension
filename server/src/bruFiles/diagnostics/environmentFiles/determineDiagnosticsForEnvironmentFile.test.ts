import { describe, it, expect } from "@jest/globals";
import {
    BrunoFileType,
    parseBruFile,
    TextDocumentHelper,
} from "@global_shared";
import { determineDiagnosticsForEnvironmentFile } from "./determineDiagnosticsForEnvironmentFile";
import { NonBlockSpecificDiagnosticCode } from "../shared/diagnosticCodes/nonBlockSpecificDiagnosticCodeEnum";
import { RelevantWithinEnvironmentFileDiagnosticCode } from "../shared/diagnosticCodes/relevantWithinEnvironmentFileDiagnosticCodeEnum";

describe("determineDiagnosticsForEnvironmentFile", () => {
    it("parses a simple environment file string and returns diagnostics for duplicate annotations", () => {
        const documentText = `vars {
  @description("first")
  @number
  @description("duplicate")
  first: 1
}`;
        const document = new TextDocumentHelper(documentText);
        const { blocks } = parseBruFile(
            document,
            BrunoFileType.EnvironmentFile,
        );

        expect(blocks).toHaveLength(1);
        expect(blocks[0].name).toBe("vars");

        const diagnostics = determineDiagnosticsForEnvironmentFile(
            "/tmp/collection/environments/invalid.bru",
            documentText,
        );

        expect(diagnostics).toHaveLength(2);
        expect(diagnostics.map((diagnostic) => diagnostic.code).sort()).toEqual(
            [
                NonBlockSpecificDiagnosticCode.DuplicateAnnotationOfSameSortInDictionaryBlock,
                NonBlockSpecificDiagnosticCode.DuplicateAnnotationOfSameSortInDictionaryBlock,
            ],
        );
        expect(diagnostics.map(({ range }) => range.start.line).sort()).toEqual(
            [1, 3],
        );
    });

    it("parses a simple environment file string and returns diagnostics for annotations before non simple field", () => {
        const documentText = `vars {
  @description("first")
  first: 1
  @description("invalid")
}`;
        const document = new TextDocumentHelper(documentText);
        const { blocks } = parseBruFile(
            document,
            BrunoFileType.EnvironmentFile,
        );

        expect(blocks).toHaveLength(1);
        expect(blocks[0].name).toBe("vars");

        const diagnostics = determineDiagnosticsForEnvironmentFile(
            "/tmp/collection/environments/invalid.bru",
            documentText,
        );

        expect(diagnostics).toHaveLength(1);
        const diagnostic = diagnostics[0];
        expect(diagnostic.code).toEqual(
            NonBlockSpecificDiagnosticCode.AnnotationBeforeNonSimpleFieldInDictionaryBlock,
        );
        expect(diagnostic.range.start.line).toEqual(3);
    });

    it("does not return diagnostics for descriptions that contain a colon", () => {
        const documentText = `vars {
  @description('https://example.com/first')
  first: 1
  @description("https://example.com/second")
  second: 2
  @number
  @description('see: docs')
  third: 3
}`;

        const diagnostics = determineDiagnosticsForEnvironmentFile(
            "/tmp/collection/environments/dev.bru",
            documentText,
        );

        expect(diagnostics).toHaveLength(0);
    });

    it.each([
        "@description('''see docs''')",
        "@description('''it's here: https://example.com''')",
        "@description('''''')",
        "@description('''\n    see docs\n  ''')",
    ])(
        "does not return diagnostics for a triple-quoted description: %s",
        (description) => {
            const documentText = `vars {
  ${description}
  first: 1
  second: 2
}`;
            expect(
                determineDiagnosticsForEnvironmentFile(
                    "/tmp/collection/environments/dev.bru",
                    documentText,
                ),
            ).toEqual([]);
        },
    );

    it("does not return quote-line diagnostics for multiline descriptions with text beside the opening or closing quotes", () => {
        const documentText = `vars {
  @description('''opening
    text
  closing ''')
  first: 1
}`;
        const diagnostics = determineDiagnosticsForEnvironmentFile(
            "/tmp/collection/environments/dev.bru",
            documentText,
        );

        expect(diagnostics).toEqual([]);
    });

    it("still returns a diagnostic for invalid text after closing quotes in a multiline description", () => {
        const documentText = `vars {
  @description('''opening
    text
  closing ''') extra
  first: 1
}`;
        const diagnostics = determineDiagnosticsForEnvironmentFile(
            "/tmp/collection/environments/dev.bru",
            documentText,
        );

        expect(diagnostics.map(({ code }) => code)).toEqual([
            NonBlockSpecificDiagnosticCode.InvalidStructureForMultilineDescriptionInDictionaryBlock,
        ]);
        expect(diagnostics.map(({ range }) => range.start.line)).toEqual([3]);
    });

    it("still returns diagnostics for multiline values with text beside the opening or closing quotes", () => {
        const documentText = `vars {
  first: '''opening
    text
  closing '''
}`;
        const diagnostics = determineDiagnosticsForEnvironmentFile(
            "/tmp/collection/environments/dev.bru",
            documentText,
        );

        expect(diagnostics.map(({ code }) => code)).toEqual([
            NonBlockSpecificDiagnosticCode.InvalidSMultilineStringInDictionaryBlock,
            NonBlockSpecificDiagnosticCode.InvalidSMultilineStringInDictionaryBlock,
        ]);
        expect(diagnostics.map(({ range }) => range.start.line)).toEqual([
            1, 3,
        ]);
    });

    it("still returns a diagnostic for a multiline description without closing quotes", () => {
        const documentText = `vars {
  @description('''
    not closed
  first: 1
}`;
        const diagnostics = determineDiagnosticsForEnvironmentFile(
            "/tmp/collection/environments/dev.bru",
            documentText,
        );

        expect(diagnostics).toHaveLength(2);
        expect(diagnostics.map(({ code }) => code)).toEqual([
            NonBlockSpecificDiagnosticCode.AnnotationBeforeNonSimpleFieldInDictionaryBlock,
            NonBlockSpecificDiagnosticCode.InvalidSMultilineStringInDictionaryBlock,
        ]);
        expect(diagnostics[1].message).toBe(
            "Missing closing quotes ''' for multiline string.",
        );
    });

    it("returns diagnostics for duplicate descriptions that contain a colon", () => {
        const documentText = `vars {
  @description('https://example.com/first')
  @description('https://example.com/second')
  first: 1
}`;

        const diagnostics = determineDiagnosticsForEnvironmentFile(
            "/tmp/collection/environments/dev.bru",
            documentText,
        );

        expect(diagnostics.map(({ code }) => code)).toEqual([
            NonBlockSpecificDiagnosticCode.DuplicateAnnotationOfSameSortInDictionaryBlock,
            NonBlockSpecificDiagnosticCode.DuplicateAnnotationOfSameSortInDictionaryBlock,
        ]);
        expect(diagnostics.map(({ range }) => range.start.line).sort()).toEqual(
            [1, 2],
        );
    });

    it("parses a simple environment file string and does not return diagnostic for valid annotations", () => {
        const documentText = `vars {
  @description("first")
  @number
  first: 1
}`;
        const document = new TextDocumentHelper(documentText);
        const { blocks } = parseBruFile(
            document,
            BrunoFileType.EnvironmentFile,
        );

        expect(blocks).toHaveLength(1);
        expect(blocks[0].name).toBe("vars");

        const diagnostics = determineDiagnosticsForEnvironmentFile(
            "/tmp/collection/environments/invalid.bru",
            documentText,
        );

        expect(diagnostics).toHaveLength(0);
    });

    it("does not flag a valid top level 'extends' field as text outside of blocks", () => {
        const documentText = `extends: Base

vars {
  first: 1
}`;

        const diagnostics = determineDiagnosticsForEnvironmentFile(
            "/tmp/collection/environments/valid.bru",
            documentText,
        );

        expect(diagnostics).toHaveLength(0);
    });

    it("only flags the invalid line when a valid 'extends' field is mixed with invalid text outside of blocks", () => {
        const documentText = `vars {
  url: https://asasas.com/
}

extends: asasa

extendsi: Test`;

        const diagnostics = determineDiagnosticsForEnvironmentFile(
            "/tmp/collection/environments/Test1.bru",
            documentText,
        );

        expect(diagnostics).toHaveLength(1);
        expect(diagnostics[0].code).toEqual(
            NonBlockSpecificDiagnosticCode.TextOutsideOfBlocks,
        );
        expect(diagnostics[0].range).toEqual({
            start: { line: 6, character: 0 },
            end: { line: 6, character: 14 },
        });
    });

    it("only flags the invalid line when a valid 'extends' field is mixed with invalid text outside of blocks, for a file using '\\r\\n' line breaks", () => {
        const documentText = [
            "vars {",
            "  url: https://asasas.com/",
            "}",
            "",
            "extends: asasa",
            "",
            "extendsi: Test",
        ].join("\r\n");

        const diagnostics = determineDiagnosticsForEnvironmentFile(
            "/tmp/collection/environments/Test1.bru",
            documentText,
        );

        expect(diagnostics).toHaveLength(1);
        expect(diagnostics[0].code).toEqual(
            NonBlockSpecificDiagnosticCode.TextOutsideOfBlocks,
        );
        expect(diagnostics[0].range).toEqual({
            start: { line: 6, character: 0 },
            end: { line: 6, character: 14 },
        });
    });

    it("returns a diagnostic when the 'extends' field has no value", () => {
        const documentText = `extends:

vars {
  first: 1
}`;

        const diagnostics = determineDiagnosticsForEnvironmentFile(
            "/tmp/collection/environments/invalid.bru",
            documentText,
        );

        expect(diagnostics).toHaveLength(1);
        expect(diagnostics[0].code).toEqual(
            RelevantWithinEnvironmentFileDiagnosticCode.InvalidExtendsField,
        );
    });

    it("returns a diagnostic when the 'extends' field references its own environment", () => {
        const documentText = `extends: invalid

vars {
  first: 1
}`;

        const diagnostics = determineDiagnosticsForEnvironmentFile(
            "/tmp/collection/environments/invalid.bru",
            documentText,
        );

        expect(diagnostics).toHaveLength(1);
        expect(diagnostics[0].code).toEqual(
            RelevantWithinEnvironmentFileDiagnosticCode.InvalidExtendsField,
        );
    });

    it("returns a diagnostic for each 'extends' field definition after the first one", () => {
        const documentText = `extends: Base
extends: Other
extends: Third

vars {
  first: 1
}`;

        const diagnostics = determineDiagnosticsForEnvironmentFile(
            "/tmp/collection/environments/invalid.bru",
            documentText,
        );

        expect(diagnostics).toHaveLength(2);
        expect(
            diagnostics.every(
                ({ code }) =>
                    code ==
                    RelevantWithinEnvironmentFileDiagnosticCode.ExtendsFieldDefinedMultipleTimes,
            ),
        ).toBe(true);
        expect(diagnostics.map(({ range }) => range.start.line).sort()).toEqual(
            [1, 2],
        );
    });

    it.each([
        ["an empty block", "vars:secret [\n]"],
        ["a trailing comma", "vars:secret [\n  ALPHA,\n  BETA,\n]"],
        ["blank lines", "vars:secret [\n  ALPHA,\n\n  BETA\n\n]"],
    ])(
        "returns no diagnostics for a 'vars:secret' block with %s",
        (_, secretBlock) => {
            const documentText = `vars {\n  host: localhost\n}\n\n${secretBlock}`;

            const diagnostics = determineDiagnosticsForEnvironmentFile(
                "/tmp/collection/environments/valid.bru",
                documentText,
            );

            expect(diagnostics).toEqual([]);
        },
    );

    it("returns a diagnostic for a 'vars:secret' entry with a missing comma", () => {
        const documentText = `vars {\n  host: localhost\n}\n\nvars:secret [\n  ALPHA\n  BETA\n]`;

        const diagnostics = determineDiagnosticsForEnvironmentFile(
            "/tmp/collection/environments/invalid.bru",
            documentText,
        );

        expect(diagnostics).toHaveLength(1);
        expect(diagnostics[0].code).toEqual(
            NonBlockSpecificDiagnosticCode.ArrayBlocksNotStructuredCorrectly,
        );
        expect(diagnostics[0].range.start.line).toEqual(5);
    });

    it("accepts whitespace before a comma in a 'vars:secret' block", () => {
        const documentText = `vars {\n  host: localhost\n}\n\nvars:secret [\n  ALPHA ,\n  BETA\n]`;

        const diagnostics = determineDiagnosticsForEnvironmentFile(
            "/tmp/collection/environments/valid.bru",
            documentText,
        );

        expect(diagnostics).toEqual([]);
    });

    it.each([
        "color: #CE4F3B\n\nvars {\n  baseUrl: https://example.com\n}",
        "vars {\n  baseUrl: https://example.com\n}\ncolor: #CE4F3B",
    ])(
        "returns no diagnostics for a top-level 'color' field",
        (documentText) => {
            const diagnostics = determineDiagnosticsForEnvironmentFile(
                "/tmp/collection/environments/dev.bru",
                documentText,
            );

            expect(diagnostics).toEqual([]);
        },
    );

    it("still reports unknown text outside of blocks such as 'colors'", () => {
        const documentText = `vars {\n  baseUrl: https://example.com\n}\ncolors: #CE4F3B`;

        const diagnostics = determineDiagnosticsForEnvironmentFile(
            "/tmp/collection/environments/invalid.bru",
            documentText,
        );

        expect(diagnostics).toHaveLength(1);
        expect(diagnostics[0].code).toEqual(
            NonBlockSpecificDiagnosticCode.TextOutsideOfBlocks,
        );
    });
});

describe("multiline type annotations in environment files", () => {
    it.each([
        ["object", '{\n      "a": 1\n    }'],
        ["number", "12"],
        ["boolean", "true"],
        ["boolean", "false"],
    ])("accepts a multiline @%s value: %s", (type, value) => {
        const documentText = `vars {
  @${type}
  value: '''
    ${value}
  '''
}`;

        expect(
            determineDiagnosticsForEnvironmentFile(
                "/tmp/collection/environments/dev.bru",
                documentText,
            ),
        ).toEqual([]);
    });

    it.each([
        ["object", "abc"],
        ["number", "abc"],
        ["boolean", "yes"],
    ])("reports an invalid multiline @%s value: %s", (type, value) => {
        const documentText = `vars {
  @${type}
  value: '''
    ${value}
  '''
}`;
        const diagnostics = determineDiagnosticsForEnvironmentFile(
            "/tmp/collection/environments/dev.bru",
            documentText,
        );

        expect(diagnostics).toHaveLength(1);
        expect(diagnostics[0]).toMatchObject({
            code: NonBlockSpecificDiagnosticCode.TypeAnnotationNotMatchingValueInDictionaryBlock,
            message: `Is not a valid ${type}`,
            range: {
                start: { line: 2, character: 9 },
                end: { line: 4, character: 5 },
            },
        });
    });

    it.each(["object", "number", "boolean"])(
        "only reports the missing closing quotes for an unfinished @%s value",
        (type) => {
            const documentText = `vars {
  @${type}
  value: '''
    abc
}`;
            const diagnostics = determineDiagnosticsForEnvironmentFile(
                "/tmp/collection/environments/dev.bru",
                documentText,
            );

            expect(diagnostics).toHaveLength(1);
            expect(diagnostics[0]).toMatchObject({
                code: NonBlockSpecificDiagnosticCode.InvalidSMultilineStringInDictionaryBlock,
                message: "Missing closing quotes ''' for multiline string.",
            });
        },
    );
});
