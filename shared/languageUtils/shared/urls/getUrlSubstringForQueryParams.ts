/**
 * Builds the query string for the given entries, keeping names and values
 * exactly as they are written. `URLSearchParams` must not be used for
 * writing, since it decodes them (e.g. `a%26c` would become `a&c`).
 */
export function getUrlSubstringForQueryParams(
    queryParams: [string, string][],
) {
    if (queryParams.length == 0) {
        return "";
    }

    return `?${queryParams.map(([key, value]) => `${key}=${value}`).join("&")}`;
}
