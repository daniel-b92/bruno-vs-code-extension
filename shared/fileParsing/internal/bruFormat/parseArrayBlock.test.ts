import { describe, it, expect } from "@jest/globals";
import { Position, Range, TextDocumentHelper } from "../../..";
import { parseArrayBlock } from "./parseArrayBlock";

describe("parseArrayBlock", () => {
    it("parses an empty array block", () => {
        const docHelper = new TextDocumentHelper(`vars:secret [\n]`);

        const result = parseArrayBlock(
            docHelper,
            1,
            docHelper.getLineCount() - 2,
        );

        expect(result.content).toEqual([]);
        expect(result.contentRange).toEqual(
            new Range(new Position(1, 0), new Position(1, 0)),
        );
    });

    it("parses entries with a trailing comma after the last entry", () => {
        const docHelper = new TextDocumentHelper(
            `vars:secret [\n  ALPHA,\n  BETA,\n]`,
        );

        const result = parseArrayBlock(
            docHelper,
            1,
            docHelper.getLineCount() - 2,
        );

        expect(result.content).toEqual([
            {
                disabled: false,
                entry: "ALPHA",
                entryRange: new Range(
                    new Position(1, 2),
                    new Position(1, 7),
                ),
            },
            {
                disabled: false,
                entry: "BETA",
                entryRange: new Range(new Position(2, 2), new Position(2, 6)),
            },
        ]);
        expect(result.contentRange).toEqual(
            new Range(new Position(1, 0), new Position(3, 0)),
        );
    });

    it("ignores blank lines between entries and before the closing bracket", () => {
        const docHelper = new TextDocumentHelper(
            `vars:secret [\n  ALPHA,\n\n  ~BETA,\n\n]`,
        );

        const result = parseArrayBlock(
            docHelper,
            1,
            docHelper.getLineCount() - 2,
        );

        expect(result.content).toEqual([
            {
                disabled: false,
                entry: "ALPHA",
                entryRange: new Range(
                    new Position(1, 2),
                    new Position(1, 7),
                ),
            },
            {
                disabled: true,
                entry: "BETA",
                entryRange: new Range(new Position(3, 3), new Position(3, 7)),
            },
        ]);
        expect(result.contentRange).toEqual(
            new Range(new Position(1, 0), new Position(5, 0)),
        );
    });

    it("keeps lines that do not match the entry pattern as plain text", () => {
        const docHelper = new TextDocumentHelper(
            `vars:secret [\n  ALPHA,\n  two words,\n]`,
        );

        const result = parseArrayBlock(
            docHelper,
            1,
            docHelper.getLineCount() - 2,
        );

        expect(result.content).toEqual([
            {
                disabled: false,
                entry: "ALPHA",
                entryRange: new Range(
                    new Position(1, 2),
                    new Position(1, 7),
                ),
            },
            {
                text: "  two words,",
                range: new Range(new Position(2, 0), new Position(2, 12)),
            },
        ]);
    });
});
