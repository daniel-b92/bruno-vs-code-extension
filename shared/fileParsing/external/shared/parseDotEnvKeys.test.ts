import { describe, it, expect } from "@jest/globals";
import { Position, Range, parseDotEnvKeys } from "../../..";

describe("parseDotEnvKeys", () => {
    it("returns the keys with their ranges", () => {
        expect(
            parseDotEnvKeys("API_URL=http://localhost\nTOKEN=abc\n"),
        ).toEqual([
            { key: "API_URL", keyRange: range(0, 0, 7) },
            { key: "TOKEN", keyRange: range(1, 0, 5) },
        ]);
    });

    it("returns nothing for an empty file", () => {
        expect(parseDotEnvKeys("")).toEqual([]);
    });

    it("supports the 'export' prefix and the ':' separator", () => {
        expect(
            parseDotEnvKeys("export FIRST=1\n  SECOND: 2\nTHIRD:3\n"),
        ).toEqual([
            { key: "FIRST", keyRange: range(0, 7, 12) },
            { key: "SECOND", keyRange: range(1, 2, 8) },
        ]);
    });

    it("supports whitespace around the equals sign and empty values", () => {
        expect(parseDotEnvKeys("A = 1\nB=\nC =\n")).toEqual([
            { key: "A", keyRange: range(0, 0, 1) },
            { key: "B", keyRange: range(1, 0, 1) },
            { key: "C", keyRange: range(2, 0, 1) },
        ]);
    });

    it("supports keys with dots and dashes", () => {
        expect(parseDotEnvKeys("my.key=1\nmy-key=2\n")).toEqual([
            { key: "my.key", keyRange: range(0, 0, 6) },
            { key: "my-key", keyRange: range(1, 0, 6) },
        ]);
    });

    it("ignores comments, blank lines and lines without a separator", () => {
        expect(
            parseDotEnvKeys(
                "# COMMENTED=1\n\n  # ALSO_COMMENTED=2\nNO_SEPARATOR\nVALID=1 # trailing=comment\n",
            ),
        ).toEqual([{ key: "VALID", keyRange: range(4, 0, 5) }]);
    });

    it("does not read keys from a value that contains a '#'", () => {
        expect(parseDotEnvKeys('A="x # y=1"\nB=2\n')).toEqual([
            { key: "A", keyRange: range(0, 0, 1) },
            { key: "B", keyRange: range(1, 0, 1) },
        ]);
    });

    it.each(['"', "'", "`"])(
        "skips the inner lines of multi-line values quoted with %s",
        (quote) => {
            const content = [
                `FIRST=${quote}line1`,
                "INNER=1",
                `line3${quote}`,
                "LAST=1",
            ].join("\n");

            expect(parseDotEnvKeys(content)).toEqual([
                { key: "FIRST", keyRange: range(0, 0, 5) },
                { key: "LAST", keyRange: range(3, 0, 4) },
            ]);
        },
    );

    it("returns a key that is defined multiple times only once with the range of its last definition", () => {
        expect(parseDotEnvKeys("A=1\nB=2\nA=3\n")).toEqual([
            { key: "A", keyRange: range(2, 0, 1) },
            { key: "B", keyRange: range(1, 0, 1) },
        ]);
    });

    it("handles CRLF line breaks", () => {
        expect(parseDotEnvKeys('A=1\r\nB="x\r\ny"\r\nC=3\r\n')).toEqual([
            { key: "A", keyRange: range(0, 0, 1) },
            { key: "B", keyRange: range(1, 0, 1) },
            { key: "C", keyRange: range(3, 0, 1) },
        ]);
    });

    it("does not include values in the result", () => {
        expect(
            JSON.stringify(parseDotEnvKeys("SECRET=fake-value\n")),
        ).not.toContain("fake-value");
    });
});

function range(line: number, startChar: number, endChar: number) {
    return new Range(
        new Position(line, startChar),
        new Position(line, endChar),
    );
}
