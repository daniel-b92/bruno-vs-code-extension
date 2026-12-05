/** The operators that Bruno supports for assertions. They are the same in `.bru` and `yaml` files. */
export enum AssertionOperator {
    Equals = "eq",
    NotEquals = "neq",
    GreaterThan = "gt",
    GreaterThanOrEqual = "gte",
    LessThan = "lt",
    LessThanOrEqual = "lte",
    In = "in",
    NotIn = "notIn",
    Contains = "contains",
    NotContains = "notContains",
    Length = "length",
    Matches = "matches",
    NotMatches = "notMatches",
    StartsWith = "startsWith",
    EndsWith = "endsWith",
    Between = "between",
    IsEmpty = "isEmpty",
    IsNotEmpty = "isNotEmpty",
    IsNull = "isNull",
    IsUndefined = "isUndefined",
    IsDefined = "isDefined",
    IsTruthy = "isTruthy",
    IsFalsy = "isFalsy",
    IsJson = "isJson",
    IsNumber = "isNumber",
    IsString = "isString",
    IsBoolean = "isBoolean",
    IsArray = "isArray",
}

/** The operators that don't need an operand (Bruno ignores an operand for them). */
export function getUnaryAssertionOperators(): AssertionOperator[] {
    return [
        AssertionOperator.IsEmpty,
        AssertionOperator.IsNotEmpty,
        AssertionOperator.IsNull,
        AssertionOperator.IsUndefined,
        AssertionOperator.IsDefined,
        AssertionOperator.IsTruthy,
        AssertionOperator.IsFalsy,
        AssertionOperator.IsJson,
        AssertionOperator.IsNumber,
        AssertionOperator.IsString,
        AssertionOperator.IsBoolean,
        AssertionOperator.IsArray,
    ];
}

export function isUnaryAssertionOperator(operator: AssertionOperator) {
    return getUnaryAssertionOperators().includes(operator);
}

export function isAssertionOperator(value: string): value is AssertionOperator {
    return (Object.values(AssertionOperator) as string[]).includes(value);
}

/** Commonly asserted expressions, which are offered as completions. */
export function getCommonAssertionExpressions() {
    return ["res.status", "res.body", "res.headers", "res.responseTime"];
}

/**
 * Finds the operator that the given word was most likely meant to be (e.g. `notcontains` -> `notContains`, `startWith` -> `startsWith`).
 * Returns `undefined` for words that are more likely to be values (e.g. `200`, `null` or `active`).
 *
 * If the word is the whole value (no value follows it), only operators without a value are suggested.
 * Otherwise a word like `IN` (a country code) would be mistaken for the operator `in`,
 * which would not make sense without a value anyway.
 */
export function findSimilarAssertionOperator(
    word: string,
    hasOperand: boolean,
): AssertionOperator | undefined {
    const lowerCaseWord = word.toLowerCase();
    const operators = hasOperand
        ? Object.values(AssertionOperator)
        : getUnaryAssertionOperators();

    const matchIgnoringCase = operators.find(
        (operator) => operator.toLowerCase() == lowerCaseWord,
    );

    if (matchIgnoringCase || word.length < 5) {
        return matchIgnoringCase;
    }

    return operators.find(
        (operator) =>
            getEditDistance(operator.toLowerCase(), lowerCaseWord) <= 1,
    );
}

function getEditDistance(a: string, b: string) {
    let previousRow = Array.from({ length: b.length + 1 }, (_, i) => i);

    for (let i = 1; i <= a.length; i++) {
        const row = [i];

        for (let j = 1; j <= b.length; j++) {
            row.push(
                Math.min(
                    previousRow[j] + 1,
                    row[j - 1] + 1,
                    previousRow[j - 1] + (a[i - 1] == b[j - 1] ? 0 : 1),
                ),
            );
        }
        previousRow = row;
    }

    return previousRow[b.length];
}
