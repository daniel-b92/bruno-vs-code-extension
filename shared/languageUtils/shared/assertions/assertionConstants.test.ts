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
    ])("finds the operator for '%s'", (word, expected) => {
        expect(findSimilarAssertionOperator(word)).toBe(expected);
    });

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
        expect(findSimilarAssertionOperator(word)).toBeUndefined();
    });
});
