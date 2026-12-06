import { describe, it, expect } from "@jest/globals";
import { Position, TextDocumentHelper } from "../../..";
import { isInsideSingleQuotedYamlScalar } from "./isInsideSingleQuotedYamlScalar";

describe("isInsideSingleQuotedYamlScalar", () => {
    it.each([
        ["url: '{{dy'", 0, 9],
        ["url: '{{dy", 0, 10],
        ["url: 'abc''{{dy'", 0, 14],
        ["a:\n  url: 'x {{dy' # comment\nb: 1", 1, 13],
        ["- 'x {{dy'", 0, 9],
        ["a:\n  url: '{{dy\nb: 1", 1, 12],
    ])("returns true for the position %#: '%s'", (text, line, character) => {
        expect(
            isInsideSingleQuotedYamlScalar(...args(text, line, character)),
        ).toBe(true);
    });

    it.each([
        ["url: {{dy", 0, 9],
        ['url: "{{dy"', 0, 10],
        ['url: "it\'s {{dy"', 0, 14],
        ["url: 'x' # {{dy", 0, 14],
        ["url: 'x'", 0, 8],
        ["url: 'x'\nb: {{dy", 1, 7],
        ["data: |-\n  'x {{dy", 1, 9],
    ])("returns false for the position %#: '%s'", (text, line, character) => {
        expect(
            isInsideSingleQuotedYamlScalar(...args(text, line, character)),
        ).toBe(false);
    });
});

function args(text: string, line: number, character: number) {
    return [
        new TextDocumentHelper(text),
        new Position(line, character),
    ] as const;
}
