import { describe, it, expect } from "@jest/globals";
import { findTestDefinitions } from "./findTestDefinitions";

describe("findTestDefinitions", () => {
    it("returns the names and offsets of all tests", () => {
        const content = [
            'test("first", function () {});',
            "if (a) { test('say \\'hi\\'', () => {}) }",
            "test(`template`, () => {});",
        ].join("\n");

        expect(findTestDefinitions(content)).toEqual([
            { name: "first", offset: 0 },
            { name: "say 'hi'", offset: content.indexOf("test('") },
            { name: "template", offset: content.indexOf("test(`") },
        ]);
    });

    it("skips other calls, comments, strings and dynamic names", () => {
        const content = [
            '// test("comment")',
            "const a = 'test(\"string\")';",
            '/a/.test("method");',
            'testing("other function");',
            'test("concatenated " + name, () => {});',
            "test(`with ${substitution}`, () => {});",
            "test(name, () => {});",
        ].join("\n");

        expect(findTestDefinitions(content)).toEqual([]);
    });
});
