import { describe, it, expect } from "@jest/globals";
import {
    DictionaryBlockTypeAnnotationValue,
    isDictionaryBlockArrayField,
    isDictionaryBlockDescription,
    isDictionaryBlockSimpleField,
    isDictionaryBlockTypeAnnotation,
    Position,
    Range,
    TextDocumentHelper,
} from "../../..";
import { parseDictionaryBlock } from "./parseDictionaryBlock";

describe("parseDictionaryBlock", () => {
    it.each([
        [
            "  host \t: https://example.test",
            "host",
            2,
            false,
            "https://example.test",
            10,
        ],
        ["  ~host  : host", "host", 3, true, "host", 11],
        ["  marker : :", "marker", 2, false, ":", 11],
        ["  empty : ", "empty", 2, false, "", 8],
    ])(
        "excludes whitespace before the colon from the key in %p",
        (line, key, keyStart, disabled, value, valueStart) => {
            const docHelper = new TextDocumentHelper(`block {\n${line}\n}`);
            const result = parseDictionaryBlock(
                { docHelper, firstContentLine: 1, lastContentLine: 1 },
                {
                    supportsDescriptions: true,
                    supportsMultiLineValues: true,
                    supportsTypeAnnotations: true,
                },
            );

            expect(result?.content).toEqual([
                {
                    disabled,
                    key,
                    keyRange: getRangeForKey(1, key, keyStart),
                    value,
                    valueRange: new Range(
                        new Position(1, valueStart),
                        new Position(1, valueStart + value.length),
                    ),
                },
            ]);
        },
    );

    it("parses a dictionary block with a simple field, that has a description and a type annotation and one without", () => {
        const blockContent = `block {
  key1: value 1
  @description("first")
  @number
  key2: value2
}`;
        const docHelper = new TextDocumentHelper(blockContent);
        const result = parseDictionaryBlock(
            {
                docHelper,
                firstContentLine: 1,
                lastContentLine: 4,
            },
            {
                supportsDescriptions: true,
                supportsMultiLineValues: true,
                supportsTypeAnnotations: true,
            },
        );

        expect(result).toBeDefined();
        const { content, contentRange } = result!;

        expect(contentRange).toEqual(
            new Range(new Position(1, 0), new Position(5, 0)),
        );

        expect(content).toHaveLength(4);
        expect(content).toContainEqual({
            disabled: false,
            key: "key1",
            keyRange: getRangeForKey(1, "key1", 2),
            value: "value 1",
            valueRange: getRangeForSingleLineValue(1, "key1", "value 1", 2),
        });
        expect(content).toContainEqual({
            range: new Range(
                new Position(2, 2),
                new Position(2, 2 + '@description("first")'.length),
            ),
        });
        expect(content).toContainEqual({
            range: new Range(
                new Position(3, 2),
                new Position(3, 2 + "@number".length),
            ),
            value: DictionaryBlockTypeAnnotationValue.Number,
        });
        expect(content).toContainEqual({
            disabled: false,
            key: "key2",
            keyRange: getRangeForKey(4, "key2", 2),
            value: "value2",
            valueRange: getRangeForSingleLineValue(4, "key2", "value2", 2),
        });
    });

    it("parses a dictionary block with a simple field with multiple descriptions and type annotations", () => {
        const blockContent = `block {
  @description("first")
  @number
  @object
  @description('other bla')
  key2: value2
}`;
        const docHelper = new TextDocumentHelper(blockContent);
        const result = parseDictionaryBlock(
            { docHelper, firstContentLine: 1, lastContentLine: 5 },
            {
                supportsDescriptions: true,
                supportsMultiLineValues: true,
                supportsTypeAnnotations: true,
            },
        );

        expect(result).toBeDefined();
        const { content, contentRange } = result!;

        expect(contentRange).toEqual(
            new Range(new Position(1, 0), new Position(6, 0)),
        );

        expect(content).toHaveLength(5);
        expect(content).toContainEqual({
            range: new Range(
                new Position(1, 2),
                new Position(1, 2 + '@description("first")'.length),
            ),
        });
        expect(content).toContainEqual({
            range: new Range(
                new Position(2, 2),
                new Position(2, 2 + "@number".length),
            ),
            value: DictionaryBlockTypeAnnotationValue.Number,
        });
        expect(content).toContainEqual({
            range: new Range(
                new Position(3, 2),
                new Position(3, 2 + "@object".length),
            ),
            value: DictionaryBlockTypeAnnotationValue.Object,
        });
        expect(content).toContainEqual({
            range: new Range(
                new Position(4, 2),
                new Position(4, 2 + "@description('other bla')".length),
            ),
        });
        expect(content).toContainEqual({
            disabled: false,
            key: "key2",
            keyRange: getRangeForKey(5, "key2", 2),
            value: "value2",
            valueRange: getRangeForSingleLineValue(5, "key2", "value2", 2),
        });
    });

    it("parses a dictionary block with an array field", () => {
        const blockContent = `block {
  key1: [
    val aaas
    val 22
  ]
}`;
        const docHelper = new TextDocumentHelper(blockContent);
        const result = parseDictionaryBlock(
            { docHelper, firstContentLine: 1, lastContentLine: 4 },
            {
                supportsDescriptions: true,
                supportsMultiLineValues: true,
                supportsTypeAnnotations: true,
            },
        );

        expect(result).toBeDefined();
        const { content } = result!;

        expect(content).toHaveLength(1);
        expect(content[0]).toEqual({
            disabled: false,
            key: "key1",
            keyRange: getRangeForKey(1, "key1", 2),
            values: [
                {
                    content: "val aaas",
                    range: new Range(
                        new Position(2, 4),
                        new Position(2, 4 + "val aaas".length),
                    ),
                },
                {
                    content: "val 22",
                    range: new Range(
                        new Position(3, 4),
                        new Position(3, 4 + "val 22".length),
                    ),
                },
            ],
            arrayRange: {
                start: new Position(1, 2 + "key1".length + 3),
                end: new Position(4, 2),
            },
            plainTextWithinValues: [],
        });
    });

    it("parses a dictionary block with plain text in one line", () => {
        const blockContent = `block {
  key1: value 1
  bla asas
}`;
        const docHelper = new TextDocumentHelper(blockContent);
        const result = parseDictionaryBlock(
            { docHelper, firstContentLine: 1, lastContentLine: 2 },
            {
                supportsDescriptions: true,
                supportsMultiLineValues: true,
                supportsTypeAnnotations: true,
            },
        );

        expect(result).toBeDefined();
        const { content, contentRange } = result!;

        expect(contentRange).toEqual(
            new Range(new Position(1, 0), new Position(3, 0)),
        );

        expect(content).toHaveLength(2);
        expect(content).toContainEqual({
            disabled: false,
            key: "key1",
            keyRange: getRangeForKey(1, "key1", 2),
            value: "value 1",
            valueRange: getRangeForSingleLineValue(1, "key1", "value 1", 2),
        });
        expect(content).toContainEqual({
            text: "  bla asas",
            range: new Range(
                new Position(2, 0),
                new Position(2, 2 + "bla asas".length),
            ),
        });
    });

    it("parses a dictionary block with different types of disabled fields", () => {
        const blockContent = `block {
  ~key1: value 1
  ~arr1: [
    val 11
  ]
  ~arr2: '''
    vasas
  '''
}`;
        const docHelper = new TextDocumentHelper(blockContent);
        const result = parseDictionaryBlock(
            { docHelper, firstContentLine: 1, lastContentLine: 7 },
            {
                supportsDescriptions: true,
                supportsMultiLineValues: true,
                supportsTypeAnnotations: true,
            },
        );

        expect(result).toBeDefined();
        const { content, contentRange } = result!;

        expect(contentRange).toEqual(
            new Range(new Position(1, 0), new Position(8, 0)),
        );

        expect(content).toHaveLength(3);
        expect(content).toContainEqual({
            disabled: true,
            key: "key1",
            keyRange: getRangeForKey(1, "key1", 3),
            value: "value 1",
            valueRange: getRangeForSingleLineValue(1, "key1", "value 1", 3),
        });
        expect(content).toContainEqual({
            disabled: true,
            key: "arr1",
            keyRange: getRangeForKey(2, "arr1", 3),
            values: [
                {
                    content: "val 11",
                    range: new Range(
                        new Position(3, 4),
                        new Position(3, 4 + "val 11".length),
                    ),
                },
            ],
            arrayRange: {
                start: new Position(2, 3 + "arr1".length + 3),
                end: new Position(4, 2),
            },
            plainTextWithinValues: [],
        });
        expect(content).toContainEqual({
            disabled: true,
            key: "arr2",
            keyRange: getRangeForKey(5, "arr2", 3),
            value: "'''\n    vasas\n  '''",
            valueRange: new Range(
                new Position(5, 3 + "arr2: ".length),
                new Position(7, 5),
            ),
            multilineValueSpecificData: {},
        });
    });

    it("parses single line descriptions that contain a colon as descriptions", () => {
        const blockContent = `block {
  @description('https://example.com/first')
  first: 1
  @description("see: docs")
  second: 2
}`;
        const docHelper = new TextDocumentHelper(blockContent);
        const result = parseDictionaryBlock(
            { docHelper, firstContentLine: 1, lastContentLine: 4 },
            {
                supportsDescriptions: true,
                supportsMultiLineValues: true,
                supportsTypeAnnotations: true,
            },
        );

        expect(result).toBeDefined();
        const { content } = result!;

        expect(content).toHaveLength(4);
        expect(content).toContainEqual({
            range: new Range(
                new Position(1, 2),
                new Position(
                    1,
                    2 + "@description('https://example.com/first')".length,
                ),
            ),
        });
        expect(content).toContainEqual({
            disabled: false,
            key: "first",
            keyRange: getRangeForKey(2, "first", 2),
            value: "1",
            valueRange: getRangeForSingleLineValue(2, "first", "1", 2),
        });
        expect(content).toContainEqual({
            range: new Range(
                new Position(3, 2),
                new Position(3, 2 + '@description("see: docs")'.length),
            ),
        });
        expect(content).toContainEqual({
            disabled: false,
            key: "second",
            keyRange: getRangeForKey(4, "second", 2),
            value: "2",
            valueRange: getRangeForSingleLineValue(4, "second", "2", 2),
        });
    });

    it.each([
        "@description('''see docs''')",
        "@description('''it's here: https://example.com''')",
        "@description('''''')",
    ])(
        "parses '%s' as a single line description followed by fields",
        (description) => {
            const docHelper = new TextDocumentHelper(`block {
  ${description}
  first: 1
  second: 2
}`);
            const result = parseDictionaryBlock(
                { docHelper, firstContentLine: 1, lastContentLine: 3 },
                {
                    supportsDescriptions: true,
                    supportsMultiLineValues: true,
                    supportsTypeAnnotations: true,
                },
            );

            expect(result.content).toEqual([
                {
                    range: new Range(
                        new Position(1, 2),
                        new Position(1, 2 + description.length),
                    ),
                },
                {
                    disabled: false,
                    key: "first",
                    keyRange: getRangeForKey(2, "first", 2),
                    value: "1",
                    valueRange: getRangeForSingleLineValue(2, "first", "1", 2),
                },
                {
                    disabled: false,
                    key: "second",
                    keyRange: getRangeForKey(3, "second", 2),
                    value: "2",
                    valueRange: getRangeForSingleLineValue(3, "second", "2", 2),
                },
            ]);
        },
    );

    it.each([
        { prefix: "", disabled: false, value: "'''abc'''" },
        { prefix: "~", disabled: true, value: "'''abc'''" },
        { prefix: "", disabled: false, value: "''''''" },
        {
            prefix: "",
            disabled: false,
            value: "'''{\"a\": 1}''' @contentType(application/json)",
        },
    ])(
        "parses the triple-quoted single line value '$prefix$value' without swallowing later fields",
        ({ prefix, disabled, value }) => {
            const docHelper = new TextDocumentHelper(`block {
  ${prefix}key: ${value}
  first: 1
  second: '''
    text
  '''
}`);
            const { content } = parseDictionaryBlock(
                { docHelper, firstContentLine: 1, lastContentLine: 5 },
                {
                    supportsDescriptions: true,
                    supportsMultiLineValues: true,
                    supportsTypeAnnotations: true,
                },
            );

            expect(content).toHaveLength(3);
            const keyStart = 2 + prefix.length;
            expect(content[0]).toEqual({
                disabled,
                key: "key",
                keyRange: getRangeForKey(1, "key", keyStart),
                value,
                valueRange: getRangeForSingleLineValue(
                    1,
                    "key",
                    value,
                    keyStart,
                ),
            });
            expect(content[1]).toMatchObject({ key: "first", value: "1" });
            expect(content[2]).toMatchObject({
                key: "second",
                multilineValueSpecificData: {},
            });
        },
    );

    it.each([
        "@description('''abc''') extra",
        "@description('''abc'''",
        "@description('''say 'hi'''')",
        "@description('''https://example.com''') extra",
    ])(
        "parses the malformed description '%s' as plain text without swallowing later fields",
        (description) => {
            const docHelper = new TextDocumentHelper(`block {
  ${description}
  first: 1
}`);
            const { content } = parseDictionaryBlock(
                { docHelper, firstContentLine: 1, lastContentLine: 2 },
                {
                    supportsDescriptions: true,
                    supportsMultiLineValues: true,
                    supportsTypeAnnotations: true,
                },
            );

            expect(content).toHaveLength(2);
            expect(content[0]).toEqual({
                text: `  ${description}`,
                range: docHelper.getRangeForLine(1),
            });
            expect(content[1]).toMatchObject({ key: "first", value: "1" });
        },
    );

    it("parses a multiline description with a colon in its opening line as a description", () => {
        const blockContent = `block {
  @description('''see: docs
  https://example.com
  ''')
  first: 1
}`;
        const docHelper = new TextDocumentHelper(blockContent);
        const result = parseDictionaryBlock(
            { docHelper, firstContentLine: 1, lastContentLine: 4 },
            {
                supportsDescriptions: true,
                supportsMultiLineValues: true,
                supportsTypeAnnotations: true,
            },
        );

        expect(result).toBeDefined();
        const { content } = result!;

        expect(content).toHaveLength(2);
        expect(isDictionaryBlockDescription(content[0])).toBe(true);
        expect(content[0]).toMatchObject({
            range: new Range(
                new Position(1, "  @description(".length),
                new Position(3, "  '''".length),
            ),
        });
        expect(content[1]).toEqual({
            disabled: false,
            key: "first",
            keyRange: getRangeForKey(4, "first", 2),
            value: "1",
            valueRange: getRangeForSingleLineValue(4, "first", "1", 2),
        });
    });

    it("parses a description with a colon as a field if the block does not support descriptions", () => {
        const blockContent = `block {
  @description('https://example.com')
}`;
        const docHelper = new TextDocumentHelper(blockContent);
        const result = parseDictionaryBlock(
            { docHelper, firstContentLine: 1, lastContentLine: 1 },
            {
                supportsDescriptions: false,
                supportsMultiLineValues: true,
                supportsTypeAnnotations: true,
            },
        );

        expect(result).toBeDefined();
        const { content } = result!;

        expect(content).toHaveLength(1);
        expect(isDictionaryBlockSimpleField(content[0])).toBe(true);
    });

    it("parses a dictionary block with a multiline description with invalid text in opening and closing line", () => {
        const blockContent = `block {
  @description(''' first line
    vasas
  last line ''') bla
}`;
        const docHelper = new TextDocumentHelper(blockContent);
        const result = parseDictionaryBlock(
            { docHelper, firstContentLine: 1, lastContentLine: 3 },
            {
                supportsDescriptions: true,
                supportsMultiLineValues: true,
                supportsTypeAnnotations: true,
            },
        );

        expect(result).toBeDefined();
        const { content } = result!;

        expect(content).toHaveLength(1);
        expect(content[0]).toEqual({
            range: new Range(
                new Position(1, "  @description(".length),
                new Position(3, "  last line '''".length),
            ),
            multilineValueSpecificData: {
                invalidIncludedTextInOpeningLine: new Range(
                    new Position(
                        1,
                        docHelper.getLineByIndex(1).indexOf("first line"),
                    ),
                    docHelper.getRangeForLine(1)!.end,
                ),
                invalidIncludedTextInClosingLine: new Range(
                    new Position(3, 2),
                    new Position(3, "  last line".length),
                ),
                tailingTextAfterClosingQuotes: new Range(
                    new Position(3, docHelper.getLineByIndex(3).indexOf(")")),
                    docHelper.getRangeForLine(3)!.end,
                ),
            },
        });
    });

    it("parses a dictionary block with a multiline description without closing quotes", () => {
        const blockContent = `block {
  @description('''
    vasas
    last line
}`;
        const docHelper = new TextDocumentHelper(blockContent);
        const result = parseDictionaryBlock(
            { docHelper, firstContentLine: 1, lastContentLine: 3 },
            {
                supportsDescriptions: true,
                supportsMultiLineValues: true,
                supportsTypeAnnotations: true,
            },
        );

        expect(result).toBeDefined();
        const { content } = result!;

        expect(content).toHaveLength(1);
        expect(content[0]).toEqual({
            range: new Range(
                new Position(1, "  @description(".length),
                new Position(3, "    last line".length),
            ),
            multilineValueSpecificData: { err: "missingClosingQuotes" },
        });
    });

    it("parses a dictionary block with a simple field with multiline value without closing quotes", () => {
        const blockContent = `block {
  arr2: '''
    vasas
    asas
}`;
        const docHelper = new TextDocumentHelper(blockContent);
        const result = parseDictionaryBlock(
            { docHelper, firstContentLine: 1, lastContentLine: 3 },
            {
                supportsDescriptions: true,
                supportsMultiLineValues: true,
                supportsTypeAnnotations: true,
            },
        );

        expect(result).toBeDefined();
        const { content } = result!;

        expect(content).toHaveLength(1);
        expect(content[0]).toEqual({
            disabled: false,
            key: "arr2",
            keyRange: getRangeForKey(1, "arr2", 2),
            value: "'''\n    vasas\n    asas",
            valueRange: new Range(
                new Position(1, 2 + "arr2: ".length),
                new Position(3, 4 + "asas".length),
            ),
            multilineValueSpecificData: { err: "missingClosingQuotes" },
        });
    });

    it("parses a dictionary block that does not support any annotations or multiline values", () => {
        const blockContent = `block {
  @description("first")
  @number
  key2: '''
    value2
  '''
}`;
        const docHelper = new TextDocumentHelper(blockContent);
        const result = parseDictionaryBlock(
            { docHelper, firstContentLine: 1, lastContentLine: 5 },
            {
                supportsDescriptions: false,
                supportsMultiLineValues: false,
                supportsTypeAnnotations: false,
            },
        );

        expect(result).toBeDefined();
        const { content } = result!;

        expect(content).toHaveLength(5);
        expect(content.filter(isDictionaryBlockDescription)).toHaveLength(0);
        expect(content.filter(isDictionaryBlockTypeAnnotation)).toHaveLength(0);
        expect(
            content
                .filter(isDictionaryBlockSimpleField)
                .filter(
                    ({ multilineValueSpecificData }) =>
                        multilineValueSpecificData != undefined,
                ),
        ).toHaveLength(0);
        expect(content.filter(isDictionaryBlockArrayField)).toHaveLength(0);

        const simpleFields = content.filter(isDictionaryBlockSimpleField);
        expect(simpleFields).toHaveLength(1);
        expect(simpleFields[0]).toEqual({
            disabled: false,
            key: "key2",
            keyRange: getRangeForKey(3, "key2", 2),
            value: "'''",
            valueRange: getRangeForSingleLineValue(3, "key2", "'''", 2),
        });
    });
});

function getRangeForKey(line: number, keyContent: string, startChar = 2) {
    return new Range(
        new Position(line, startChar),
        new Position(line, startChar + keyContent.length),
    );
}

function getRangeForSingleLineValue(
    line: number,
    keyContent: string,
    valueContent: string,
    keyStartChar = 2,
) {
    const startPosition = new Position(
        line,
        keyStartChar + keyContent.length + 2,
    );
    return new Range(
        startPosition,
        new Position(line, startPosition.character + valueContent.length),
    );
}
