import {
    AssertionOperator,
    BrunoFileType,
    doesRequestTypeSupportUrlParams,
    getRequestTypeField,
    parseBruFile,
    RequestFileBlockName,
    TextDocumentHelper,
} from "@global_shared";
import { CodeAction, Diagnostic, TextEdit } from "vscode-languageserver";
import {
    FixDefinition,
    toQuickFixes,
} from "../../shared/urlParamsSyncing/toQuickFixes";
import { isAssertionOperatorDiagnosticData } from "../diagnostics/requestFiles/getAssertBlockSpecificDiagnostics";
import { RelevantWithinAssertBlockDiagnosticCode } from "../diagnostics/shared/diagnosticCodes/relevantWithinAssertBlockDiagnosticCodeEnum";
import { NonBlockSpecificDiagnosticCode } from "../diagnostics/shared/diagnosticCodes/nonBlockSpecificDiagnosticCodeEnum";
import { updatePathParamsKeysToMatchUrl } from "../paramsSyncing/updatePathParamsKeysToMatchUrl";
import { updateQueryParamsBlockToMatchUrl } from "../paramsSyncing/updateQueryParamsBlockToMatchUrl";
import { updateUrlToMatchQueryParams } from "../paramsSyncing/updateUrlToMatchQueryParams";

export function handleCodeActionRequest({
    uri,
    fileContent,
    diagnostics,
}: {
    uri: string;
    fileContent: string;
    diagnostics: Diagnostic[];
}): CodeAction[] {
    const docHelper = new TextDocumentHelper(fileContent);
    const { blocks } = parseBruFile(docHelper, BrunoFileType.RequestFile);

    // Assertions can be defined for all request types.
    // The fixes are not shared between diagnostics, because each one edits its own assertion.
    const assertionFixes = diagnostics.flatMap((diagnostic) =>
        toQuickFixes(uri, [diagnostic], getFixesForAssertionDiagnostic),
    );

    if (!doesRequestTypeSupportUrlParams(getRequestTypeField(blocks)?.value)) {
        return assertionFixes;
    }

    return assertionFixes.concat(
        toQuickFixes(uri, diagnostics, ({ code }) =>
            getFixesForUrlParamsDiagnostic(code, {
                updateUrl: () => updateUrlToMatchQueryParams(blocks),
                updateQueryParamsBlock: () =>
                    updateQueryParamsBlockToMatchUrl(docHelper, blocks),
                updatePathParamsBlock: () =>
                    updatePathParamsKeysToMatchUrl(docHelper, blocks),
            }),
        ),
    );
}

function getFixesForAssertionDiagnostic({
    code,
    range,
    data,
}: Diagnostic): FixDefinition[] {
    if (
        code == RelevantWithinAssertBlockDiagnosticCode.MisspelledOperator &&
        isAssertionOperatorDiagnosticData(data)
    ) {
        const { suggestedOperator } = data;

        return [
            {
                title: `Replace with operator '${suggestedOperator}'`,
                getEdits: () => TextEdit.replace(range, suggestedOperator),
            },
        ];
    }

    if (code == RelevantWithinAssertBlockDiagnosticCode.ValueWithoutOperator) {
        const operator = AssertionOperator.Equals;

        return [
            {
                title: `Add the operator '${operator}'`,
                getEdits: () => TextEdit.insert(range.start, `${operator} `),
            },
        ];
    }

    return [];
}

function getFixesForUrlParamsDiagnostic(
    code: Diagnostic["code"],
    edits: {
        updateUrl: () => TextEdit | TextEdit[];
        updateQueryParamsBlock: () => TextEdit | TextEdit[];
        updatePathParamsBlock: () => TextEdit | TextEdit[];
    },
): FixDefinition[] {
    const queryParamsBlockName = RequestFileBlockName.QueryParams;
    const pathParamsBlockName = RequestFileBlockName.PathParams;

    const updateQueryParamsBlock = {
        title: `Update '${queryParamsBlockName}' block to match URL`,
        getEdits: edits.updateQueryParamsBlock,
    };
    const updatePathParamsBlock = {
        title: `Update '${pathParamsBlockName}' block to match URL`,
        getEdits: edits.updatePathParamsBlock,
    };

    switch (code) {
        case NonBlockSpecificDiagnosticCode.UrlFromMethodBlockNotMatchingQueryParamsBlock:
            return [
                {
                    title: `Update URL to match '${queryParamsBlockName}' block`,
                    getEdits: edits.updateUrl,
                },
                updateQueryParamsBlock,
            ];
        case NonBlockSpecificDiagnosticCode.QueryParamsBlockMissing:
            return [
                {
                    title: "Remove query params from URL",
                    getEdits: edits.updateUrl,
                },
                updateQueryParamsBlock,
            ];
        case NonBlockSpecificDiagnosticCode.UrlFromMethodBlockMissingPathParams:
        case NonBlockSpecificDiagnosticCode.PathParamsBlockMissingValuesFromUrl:
        case NonBlockSpecificDiagnosticCode.UrlFromMethodBlockNotMatchingPathParamsBlock:
        case NonBlockSpecificDiagnosticCode.PathParamsBlockMissing:
            return [updatePathParamsBlock];
        default:
            return [];
    }
}
