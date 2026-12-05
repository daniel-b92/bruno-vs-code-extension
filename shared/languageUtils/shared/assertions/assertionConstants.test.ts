import { describe, expect, it } from "@jest/globals";
import {
    AssertionOperator,
    findSimilarAssertionOperator,
} from "./assertionConstants";

describe("findSimilarAssertionOperator", () => {
    it.each([
        ["EQ", AssertionOperator.Equals],
        ["notcontains", AssertionOperator.NotContains],
        ["ISJSON", AssertionOperator.IsJson],
        ["startWith", AssertionOperator.StartsWith],
        ["contain", AssertionOperator.Contains],
        ["isNumbr", AssertionOperator.IsNumber],
    ])("finds the operator for '%s' if a value follows", (word, expected) => {
        expect(findSimilarAssertionOperator(word, true)).toBe(expected);
    });

    it.each([
        ["ISJSON", AssertionOperator.IsJson],
        ["isNumbr", AssertionOperator.IsNumber],
    ])(
        "finds the operator without value for '%s' if no value follows",
        (word, expected) => {
            expect(findSimilarAssertionOperator(word, false)).toBe(expected);
        },
    );

    it.each(["IN", "LT", "EQ", "notcontains", "startWith"])(
        "treats '%s' as a value if no value follows, because the operator would need one",
        (word) => {
            expect(findSimilarAssertionOperator(word, false)).toBeUndefined();
        },
    );

    it.each([
        "200",
        "null",
        "true",
        "empty",
        "active",
        "equal",
        "inactive",
        "",
    ])("treats '%s' as a value", (word) => {
        expect(findSimilarAssertionOperator(word, true)).toBeUndefined();
        expect(findSimilarAssertionOperator(word, false)).toBeUndefined();
    });
});
