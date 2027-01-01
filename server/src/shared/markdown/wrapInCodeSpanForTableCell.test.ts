import { describe, it, expect } from "@jest/globals";
import { wrapInCodeSpanForTableCell } from "./wrapInCodeSpanForTableCell";

describe("wrapInCodeSpanForTableCell", () => {
    it("wraps plain content like wrapInCodeSpan", () => {
        expect(wrapInCodeSpanForTableCell("plain-value")).toBe("`plain-value`");
    });

    it("escapes a pipe so it does not split the table cell", () => {
        expect(wrapInCodeSpanForTableCell("a|b")).toBe("`a\\|b`");
    });

    it("escapes every pipe in the content", () => {
        expect(wrapInCodeSpanForTableCell("a|b|c")).toBe("`a\\|b\\|c`");
    });

    it("escapes pipes inside a multi-backtick fence", () => {
        expect(wrapInCodeSpanForTableCell("has`backtick|pipe")).toBe(
            "``has`backtick\\|pipe``",
        );
    });

    it("keeps the padding for content that starts and ends with a backtick", () => {
        expect(wrapInCodeSpanForTableCell("`leading|trailing`")).toBe(
            "`` `leading\\|trailing` ``",
        );
    });

    it("escapes backslashes before pipes", () => {
        expect(wrapInCodeSpanForTableCell("a\\|b")).toBe(
            "`a" + "\\".repeat(3) + "|b`",
        );
    });
});
