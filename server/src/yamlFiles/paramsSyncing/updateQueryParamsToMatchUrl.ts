import {
    getQueryParamEntriesFromUrl,
    getQueryParamsFromUrl,
    HttpParamType,
    ParsedHttpParam,
    TextDocumentHelper,
} from "@global_shared";
import { TextEdit } from "vscode-languageserver";
import { applyParamChanges, ParamChanges } from "./editParamsEntries";
import {
    getExpectedUrlQueryParams,
    YamlUrlParamsInfo,
} from "./getYamlUrlParamsInfo";

/**
 * Counterpart to `updateUrlToMatchQueryParams`: Makes the enabled query params from `params` match the URL.
 * Disabled entries and path params are kept.
 */
export function updateQueryParamsToMatchUrl(
    docHelper: TextDocumentHelper,
    info: YamlUrlParamsInfo,
): TextEdit[] {
    return applyParamChanges(docHelper, info, [getQueryParamChanges(info)]);
}

export function getQueryParamChanges({
    url,
    enabledQueryParams,
}: YamlUrlParamsInfo): ParamChanges {
    const queryParamsFromUrl =
        getQueryParamsFromUrl(url.value) ?? new URLSearchParams();

    if (
        queryParamsFromUrl.toString() ==
        getExpectedUrlQueryParams(enabledQueryParams).toString()
    ) {
        return { remove: [], add: [] };
    }

    // Match occurrences of the same name in their original order.
    const existingEntries = new Map<string, ParsedHttpParam[]>();
    for (const { name, entry } of enabledQueryParams) {
        const occurrences = existingEntries.get(name) ?? [];
        occurrences.push(entry);
        existingEntries.set(name, occurrences);
    }

    return {
        remove: enabledQueryParams.map(({ entry }) => entry),
        // The values are kept exactly as they are written in the URL.
        add: getQueryParamEntriesFromUrl(url.value).map(([name, value]) => ({
            name,
            value,
            type: HttpParamType.Query,
            existing: existingEntries.get(name)?.shift(),
        })),
        addInPlaceOf: enabledQueryParams[0]?.entry,
    };
}
