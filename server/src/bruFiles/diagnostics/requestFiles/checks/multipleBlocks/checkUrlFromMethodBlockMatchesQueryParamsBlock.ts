import {
    doesRequestTypeSupportUrlParams,
    DictionaryBlockSimpleField,
    getExpectedUrlQueryParamsForQueryParamsBlock,
    getQueryParamEntriesFromUrl,
    getQueryParamsFromUrl,
    getUrlFieldFromMethodBlock,
    getUrlSubstringForQueryParams,
    isBlockDictionaryBlock,
    Block,
    RequestFileBlockName,
    isDictionaryBlockSimpleField,
    Range,
} from "@global_shared";
import { DiagnosticWithCode } from "../../../interfaces";
import { NonBlockSpecificDiagnosticCode } from "../../../shared/diagnosticCodes/nonBlockSpecificDiagnosticCodeEnum";
import { getSortedDictionaryBlockFieldsByPosition } from "../../../shared/util/getSortedDictionaryBlockFieldsByPosition";
import { DiagnosticSeverity } from "vscode-languageserver";
import { URI } from "vscode-uri";

export function checkUrlFromMethodBlockMatchesQueryParamsBlock(
    filePath: string,
    blocks: Block[],
    requestType: string | undefined,
): DiagnosticWithCode | undefined {
    if (!doesRequestTypeSupportUrlParams(requestType)) {
        return undefined;
    }

    const queryParamsBlocks = blocks.filter(
        ({ name }) => name == RequestFileBlockName.QueryParams,
    );

    const urlField = getUrlFieldFromMethodBlock(blocks);

    if (
        queryParamsBlocks.length > 1 ||
        !urlField ||
        !isDictionaryBlockSimpleField(urlField)
    ) {
        return undefined;
    } else if (queryParamsBlocks.length == 0 && urlField) {
        const expectedQueryParams = getQueryParamsFromUrl(urlField.value);

        return expectedQueryParams && expectedQueryParams.size > 0
            ? getDiagnosticForMissingQueryParamsBlock(urlField)
            : undefined;
    }

    const queryParamsBlock = queryParamsBlocks[0];

    if (
        !isBlockDictionaryBlock(queryParamsBlock) ||
        !queryParamsBlock.content.every((field) =>
            isDictionaryBlockSimpleField(field),
        )
    ) {
        return undefined;
    }

    const queryParamsBlockFields = queryParamsBlock.content;

    const queryParamsFromQueryParamsBlock =
        getExpectedUrlQueryParamsForQueryParamsBlock(queryParamsBlockFields);

    const queryParamsFromUrl = getQueryParamsFromUrl(urlField.value);

    if (
        (!queryParamsFromUrl && queryParamsFromQueryParamsBlock.size > 0) ||
        (queryParamsFromUrl &&
            queryParamsFromUrl.toString() !=
                queryParamsFromQueryParamsBlock.toString())
    ) {
        return getDiagnosticForUrlNotMatchingQueryParamsBlock(
            filePath,
            urlField,
            queryParamsBlockFields,
        );
    } else {
        return undefined;
    }
}

function getDiagnosticForUrlNotMatchingQueryParamsBlock(
    filePath: string,
    urlFieldInMethodBlock: DictionaryBlockSimpleField,
    queryParamsBlockFields: DictionaryBlockSimpleField[],
): DiagnosticWithCode {
    return {
        message: `Query params from URL '${getUrlSubstringForQueryParams(
            getQueryParamEntriesFromUrl(urlFieldInMethodBlock.value),
        )}' do not match query params from '${
            RequestFileBlockName.QueryParams
        }' block '${getUrlSubstringForQueryParams(
            queryParamsBlockFields
                .filter(({ disabled }) => !disabled)
                .map(({ key, value }): [string, string] => [key, value]),
        )}'. Use the quick fix to update either of them to match the other.`,
        range: urlFieldInMethodBlock.valueRange,
        severity: DiagnosticSeverity.Error,
        relatedInformation: [
            {
                message: `'${RequestFileBlockName.QueryParams}' block`,
                location: {
                    uri: URI.file(filePath).toString(),
                    range: getRangeForFieldsInDictionaryBlock(
                        queryParamsBlockFields,
                    ),
                },
            },
        ],
        code: NonBlockSpecificDiagnosticCode.UrlFromMethodBlockNotMatchingQueryParamsBlock,
    };
}

function getRangeForFieldsInDictionaryBlock(
    fields: DictionaryBlockSimpleField[],
) {
    const sortedFields = getSortedDictionaryBlockFieldsByPosition(
        fields,
    ) as DictionaryBlockSimpleField[];

    return new Range(
        sortedFields[0].keyRange.start,
        sortedFields[sortedFields.length - 1].valueRange.end,
    );
}

function getDiagnosticForMissingQueryParamsBlock(
    urlFieldInMethodBlock: DictionaryBlockSimpleField,
): DiagnosticWithCode {
    return {
        message: `Missing a '${
            RequestFileBlockName.QueryParams
        }' block with the following entries: ${JSON.stringify(
            getQueryParamEntriesFromUrl(urlFieldInMethodBlock.value).map(
                (values) => `${values[0]}: ${values[1]}`,
            ),
            null,
            2,
        )}.`,
        range: urlFieldInMethodBlock.valueRange,
        severity: DiagnosticSeverity.Warning,
        code: NonBlockSpecificDiagnosticCode.QueryParamsBlockMissing,
    };
}
