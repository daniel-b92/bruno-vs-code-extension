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
