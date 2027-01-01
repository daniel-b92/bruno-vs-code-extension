import { getParamFields } from "../../../../paramsSyncing/getParamFields";
import {
    doesRequestTypeSupportUrlParams,
    DictionaryBlockSimpleField,
    getExpectedUrlQueryParamsForQueryParamsBlock,
    getQueryParamsFromUrl,
    getUrlFieldFromMethodBlock,
    getUrlSubstringForQueryParams,
    getKeyStringForDictionaryBlock,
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
            ? getDiagnosticForMissingQueryParamsBlock(
                  urlField,
                  expectedQueryParams,
              )
            : undefined;
    }

    const queryParamsBlock = queryParamsBlocks[0];

    const queryParamsBlockFields = isBlockDictionaryBlock(queryParamsBlock)
        ? getParamFields(queryParamsBlock.content)
        : undefined;
    if (!queryParamsBlockFields) {
        return undefined;
    }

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
            queryParamsFromQueryParamsBlock,
            queryParamsFromUrl,
        );
    } else {
        return undefined;
    }
}

function getDiagnosticForUrlNotMatchingQueryParamsBlock(
    filePath: string,
    urlFieldInMethodBlock: DictionaryBlockSimpleField,
    queryParamsBlockFields: DictionaryBlockSimpleField[],
    queryParamsFromQueryParamsBlock: URLSearchParams,
    queryParamsFromUrl: URLSearchParams | undefined,
): DiagnosticWithCode {
    return {
        message: `Query params from URL '${getUrlSubstringForQueryParams(
            queryParamsFromUrl ?? new URLSearchParams(""),
        )}' do not match query params from '${
            RequestFileBlockName.QueryParams
        }' block '${getUrlSubstringForQueryParams(
            queryParamsFromQueryParamsBlock,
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
    expectedQueryParams: URLSearchParams,
): DiagnosticWithCode {
    return {
        message: `Missing a '${
            RequestFileBlockName.QueryParams
        }' block with the following entries: ${JSON.stringify(
            Array.from(expectedQueryParams.entries()).map(
                (values) =>
                    `${getKeyStringForDictionaryBlock(values[0])}: ${values[1]}`,
            ),
            null,
            2,
        )}.`,
        range: urlFieldInMethodBlock.valueRange,
        severity: DiagnosticSeverity.Warning,
        code: NonBlockSpecificDiagnosticCode.QueryParamsBlockMissing,
    };
}
