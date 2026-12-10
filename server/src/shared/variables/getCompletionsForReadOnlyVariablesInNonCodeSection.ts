import {
    BrunoVariableType,
    getMatchingTextContainingPosition,
    isOAuth2VariableName,
    LineBreakType,
    Logger,
    Position,
    Range,
    VariableReferenceType,
} from "@global_shared";
import { CompletionItem } from "vscode-languageserver";
import { LanguageFeatureBaseRequest } from "..";
import { getAllVariableReferences } from "./getAllVariableReferences";
import { VariableSectionRequest } from "./interfaces";
import {
    GetTextEditForVariableCompletion,
    mapVariablesToCompletions,
} from "./mapVariablesToCompletions";
import { getEnvironmentChain } from "./determineUsedStaticDefinition";
import { toStaticEnvVariablesForCompletion } from "../environmentVariables/staticEnvVariableCompletionUtils";
import { mapDynamicBrunoVariablesToCompletions } from "./dynamicBrunoVariables/mapDynamicBrunoVariablesToCompletions";
import { getCollectionWithOAuth2Configs } from "./oAuth2Credentials/getOAuth2TokenIdsForCollections";
import { mapOAuth2VariablesToCompletions } from "./oAuth2Credentials/mapOAuth2VariablesToCompletions";
import {
    isProcessEnvVariableName,
    mapProcessEnvVariablesToCompletions,
} from "./processEnvVariables/mapProcessEnvVariablesToCompletions";

export function getCompletionsForReadOnlyVariablesInNonCodeSection(
    fullRequest: VariableSectionRequest,
    configuredEnvironment: string | undefined,
    /**
     * In Yaml, a plain scalar starting with `{{` would be read as a flow mapping instead of a string.
     * Determines whether the given range (the opening braces up to the end of the variable) is the start of a plain scalar and needs to be quoted.
     */
    isQuotingRequired: (rangeOfVariable: Range) => boolean,
    /** Determines whether the position is within a single-quoted string (only Yaml has them), in which a single quote must not be inserted. */
    isInsideSingleQuotedString: (position: Position) => boolean,
    /** Determines the name of the variable, whose value contains the given range (the opening braces up to the end of the variable), if there is one. */
    getNameOfDefinedVariable: (rangeOfVariable: Range) => string | undefined,
) {
    const { request, logger } = fullRequest;
    const { documentHelper, position } = request;
    const { line } = position;
    const functionType = VariableReferenceType.Read;
    // In non-code blocks with read-only variables, all kinds of variables can be accessed via the same syntax.
    const variableType = BrunoVariableType.Unknown;
    const lineContent = documentHelper.getLineByIndex(line);

    const variableParsingResult = getVariable(
        request,
        lineContent,
        isQuotingRequired,
        logger,
    );
    if (!variableParsingResult) {
        return [];
    }

    const { variable, toAppendOnInsertion, quotedValueRange, rangeOfVariable } =
        variableParsingResult;

    const getTextEditForCompletion: GetTextEditForVariableCompletion = (
        variableName: string,
        rangeToReplace: Range,
    ) =>
        quotedValueRange
            ? {
                  newText: `"{{${variableName}}}"`,
                  range: quotedValueRange,
              }
            : {
                  newText: `${variableName}${toAppendOnInsertion}`,
                  range: rangeToReplace,
              };

    const requestData = {
        variable,
        functionType,
        variableType,
        documentLineBreak:
            documentHelper.getMostUsedLineBreak() ?? LineBreakType.Lf,
    };

    // The text edit starts at the opening braces, so the filtering has to take them into account.
    const withFilterTextForQuotedValue = (items: CompletionItem[]) =>
        quotedValueRange
            ? items.map((item) => ({
                  ...item,
                  filterText: `{{${item.filterText ?? item.label}`,
              }))
            : items;

    if (isProcessEnvVariableName(variable.name)) {
        // No other variable can match the prefix, so there is no need to collect them.
        return withFilterTextForQuotedValue(
            mapProcessEnvVariablesToCompletions(
                requestData,
                fullRequest.file.collection,
                getTextEditForCompletion,
                isInsideSingleQuotedString(variable.start),
            ),
        );
    }

    const oAuth2VariableCompletions = withFilterTextForQuotedValue(
        mapOAuth2VariablesToCompletions(
            requestData,
            getCollectionWithOAuth2Configs(fullRequest),
            getTextEditForCompletion,
            request.filePath,
        ),
    );

    if (isOAuth2VariableName(variable.name)) {
        // No other variable can match the prefix, so there is no need to collect them.
        return oAuth2VariableCompletions;
    }

    const dynamicBrunoVariableCompletions = withFilterTextForQuotedValue(
        mapDynamicBrunoVariablesToCompletions(
            requestData,
            getTextEditForCompletion,
        ),
    ).concat(oAuth2VariableCompletions);

    const environmentChain = getEnvironmentChain(
        fullRequest.file.collection,
        configuredEnvironment,
        request.filePath,
    );
    const allRefs = getAllVariableReferences(
        fullRequest,
        {
            referenceType: functionType,
            variableType,
        },
        {
            configuredEnvironment: environmentChain?.[0],
        },
    );

    if (!allRefs) {
        return dynamicBrunoVariableCompletions;
    }

    const {
        staticReferences: {
            fromEnvironmentFiles,
            fromGlobalEnvironmentFiles,
            fromScriptVariableBlocks,
        },
        dynamicReferences: { withinSameFile, fromOtherFiles },
    } = allRefs;

    const completions = mapVariablesToCompletions(
        {
            staticEnvVariables:
                toStaticEnvVariablesForCompletion(fromEnvironmentFiles),
            staticGlobalEnvVariables: toStaticEnvVariablesForCompletion(
                fromGlobalEnvironmentFiles,
            ),
            staticScriptVariables: fromScriptVariableBlocks,
            environmentChain,
            dynamicVariables: {
                fromSameFile: withinSameFile,
                fromOtherFiles,
            },
        },
        requestData,
        getTextEditForCompletion,
    );

    // A variable that is used in its own value would reference itself, even if there are other definitions with the same name.
    const nameOfDefinedVariable = getNameOfDefinedVariable(rangeOfVariable);
    const completionsWithoutSelfReference = completions.filter(
        ({ label }) => label != nameOfDefinedVariable,
    );

    return withFilterTextForQuotedValue(completionsWithoutSelfReference).concat(
        dynamicBrunoVariableCompletions,
    );
}

function getVariable(
    { position, token }: LanguageFeatureBaseRequest,
    lineContent: string,
    isQuotingRequired: (rangeOfVariable: Range) => boolean,
    logger?: Logger,
) {
    const { character, line } = position;
    const matchingTextResult = getMatchingTextContainingPosition(
        position,
        lineContent,
        // Quotes can never be part of a variable name, so a closing quote of a surrounding string is not treated as such.
        /{{[^{}\s"']*/,
    );

    if (!matchingTextResult) {
        return undefined;
    }

    const {
        text: matchingText,
        startChar,
        endChar: endCharForMatchingText,
    } = matchingTextResult;
    // If the position is not after both starting brackets, provided completions would be inserted in an invalid location.
    if (character < startChar + 2 || character > endCharForMatchingText) {
        return undefined;
    }

    if (token.isCancellationRequested) {
        addLogEntryForCancellation(logger);
        return undefined;
    }

    // Avoid overwriting content that may not be directly related to the variable.
    const endCharForInsertion = Math.min(
        endCharForMatchingText,
        position.character,
    );

    const textBehindInsertion = lineContent.substring(endCharForInsertion);
    const hasClosingBraces = textBehindInsertion.startsWith("}}");
    const textBehindVariable = textBehindInsertion.substring(
        hasClosingBraces ? 2 : 0,
    );
    const rangeOfVariable = new Range(
        new Position(line, startChar),
        new Position(line, endCharForInsertion + (hasClosingBraces ? 2 : 0)),
    );
    // If more text follows the variable, it is not the whole value, so wrapping it in quotes would not be correct.
    const isOnlyContentOfValue =
        COMMENT_OR_BLANK_REGEX.test(textBehindVariable);

    return {
        rangeOfVariable,
        quotedValueRange:
            isOnlyContentOfValue && isQuotingRequired(rangeOfVariable)
                ? rangeOfVariable
                : undefined,
        variable: {
            name: matchingText.substring(2),
            start: new Position(line, startChar + 2),
            end: new Position(line, endCharForInsertion),
        },
        toAppendOnInsertion: !lineContent
            .substring(endCharForInsertion)
            .startsWith("}")
            ? "}}"
            : "",
    };
}

/** Matches text that is empty or only consists of a trailing comment. */
const COMMENT_OR_BLANK_REGEX = /^\s*(#.*)?$/;

function addLogEntryForCancellation(logger?: Logger) {
    logger?.debug(
        `Cancellation requested for completion provider for variables.`,
    );
}
