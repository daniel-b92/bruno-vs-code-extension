import {
    BrunoVariableType,
    Position,
    VariableScopeSection,
} from "@global_shared";

/**
 * @returns Whether the position is at the variable name of a `bru.*` call within an expression of a non-code section (e.g. in an assertion),
 * where language features behave like in scripts.
 */
export function isAtBrunoCallInExpression(
    { expressionRanges, variableReferences }: VariableScopeSection,
    position: Position,
) {
    return (
        (expressionRanges?.some((range) => range.contains(position)) ??
            false) &&
        variableReferences.some(
            ({ variableType, variableNameRange }) =>
                // References by name (e.g. `{{baseUrl}}`) are untyped.
                variableType != BrunoVariableType.Unknown &&
                variableNameRange.contains(position),
        )
    );
}
