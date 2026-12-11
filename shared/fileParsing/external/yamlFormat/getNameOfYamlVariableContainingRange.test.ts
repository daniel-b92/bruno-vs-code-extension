import { describe, expect, it } from "@jest/globals";
import { Position, Range, TextDocumentHelper } from "../../..";
import { getNameOfYamlVariableContainingRange } from "./getNameOfYamlVariableContainingRange";

describe("getNameOfYamlVariableContainingRange", () => {
    it.each([
        ["a quoted value", ["- name: second", '  value: "{{"']],
        ["an unclosed plain value", ["- name: second", "  value: {{"]],
        ["a value before the name", ["- value: {{", "  name: second"]],
        [
            "a value in a block scalar",
            ["- name: second", "  value: |-", "    a", "    {{"],
        ],
        [
            "a value with a type",
            ["- name: second", "  value:", "    type: string", "    data: {{"],
        ],
        [
            "a disabled variable",
            ["- name: second", "  value: {{", "  disabled: true"],
        ],
    ])("returns the name for %s", (_, definition) => {
        expect(
            getName([
                "runtime:",
                "  variables:",
                "    - name: first",
                "      value: a",
                ...definition.map((line) => `    ${line}`),
                "    - name: third",
                "      value: b",
            ]),
        ).toBe("second");
    });

    it.each([
        ["a variable without name", ["  variables:", "    - value: {{"]],
        [
            "an item of another sequence",
            [
                "  variables:",
                "    - name: first",
                "  headers:",
                "    - name: second",
                "      value: {{",
            ],
        ],
    ])("returns undefined for %s", (_, lines) => {
        expect(getName(["request:", ...lines])).toBeUndefined();
    });
});

/** Uses the range of the opening braces in the given lines. */
function getName(lines: string[]) {
    const line = lines.findIndex((content) => content.includes("{{"));
    const character = lines[line].indexOf("{{");

    return getNameOfYamlVariableContainingRange(
        new TextDocumentHelper(lines.join("\n")),
        new Range(
            new Position(line, character),
            new Position(line, character + 2),
        ),
    );
}
