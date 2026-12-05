import { describe, expect, it } from "@jest/globals";
import { Position } from "../../../../fileSystem/position";
import { Range } from "../../../../fileSystem/range";
import { AssertionOperator } from "../../../shared/assertions/assertionConstants";
import { parseAssertionValue } from "./parseAssertionValue";

describe("parseAssertionValue", () => {
    it("splits a binary assertion into operator and operand", () => {
        const result = parseAssertionValue("eq 200", rangeAt(11, "eq 200"));

        expect(result.operator?.name).toBe(AssertionOperator.Equals);
        expect(result.operator?.range).toEqual(range(11, 13));
        expect(result.operand).toEqual({ text: "200", range: range(14, 17) });
    });

    it("returns only the operator for a unary assertion", () => {
        const result = parseAssertionValue("isJson", rangeAt(11, "isJson"));

        expect(result.operator).toEqual({
            name: AssertionOperator.IsJson,
            range: range(11, 17),
        });
        expect(result.operand).toBeUndefined();
    });

    it("ignores additional spaces between the operator and the operand and at the end", () => {
        const result = parseAssertionValue(
            "gt    5  ",
            rangeAt(11, "gt    5  "),
        );

        expect(result.operator?.range).toEqual(range(11, 13));
        expect(result.operand).toEqual({ text: "5", range: range(17, 18) });
    });

    it("keeps further spaces within the operand", () => {
        const result = parseAssertionValue(
            "eq hello big world",
            rangeAt(11, "eq hello big world"),
        );

        expect(result.operand?.text).toBe("hello big world");
    });

    it("handles leading spaces", () => {
        const result = parseAssertionValue(" in 1, 2", rangeAt(10, " in 1, 2"));

        expect(result.operator?.name).toBe(AssertionOperator.In);
        expect(result.operator?.range).toEqual(range(11, 13));
        expect(result.operand).toEqual({ text: "1, 2", range: range(14, 18) });
    });

    it("keeps variable references in the operand", () => {
        const result = parseAssertionValue(
            "eq {{expectedStatus}}",
            rangeAt(11, "eq {{expectedStatus}}"),
        );

        expect(result.operand?.text).toBe("{{expectedStatus}}");
    });

    it("has no operator if the first word is unknown, and uses the whole value as operand", () => {
        const result = parseAssertionValue("200 OK", rangeAt(11, "200 OK"));

        expect(result.operator).toBeUndefined();
        expect(result.operand).toEqual({
            text: "200 OK",
            range: range(11, 17),
        });
    });

    it("is case sensitive for the operator", () => {
        const result = parseAssertionValue("EQ 5", rangeAt(11, "EQ 5"));

        expect(result.operator).toBeUndefined();
        expect(result.operand?.text).toBe("EQ 5");
    });

    it("only treats spaces (not tabs) as separator between operator and operand, like Bruno", () => {
        const withTab = parseAssertionValue("eq\t200", rangeAt(11, "eq\t200"));

        expect(withTab.operator).toBeUndefined();
        expect(withTab.operand?.text).toBe("eq\t200");

        const trailingTab = parseAssertionValue(
            "isJson\t",
            rangeAt(11, "isJson\t"),
        );

        expect(trailingTab.operator?.name).toBe(AssertionOperator.IsJson);
        expect(trailingTab.operand).toBeUndefined();
    });

    it("returns nothing for an empty value", () => {
        expect(parseAssertionValue("", rangeAt(11, ""))).toEqual({});
        expect(parseAssertionValue("   ", rangeAt(11, "   "))).toEqual({});
    });
});

const line = 3;

function range(startCharacter: number, endCharacter: number) {
    return new Range(
        new Position(line, startCharacter),
        new Position(line, endCharacter),
    );
}

function rangeAt(startCharacter: number, value: string) {
    return range(startCharacter, startCharacter + value.length);
}
