import { splitUrlFragment } from "./splitUrlFragment";

/**
 * Returns the query params from the URL as `[key, value]` entries.
 * Not using `URLSearchParams` here to keep the values exactly as they are written in the URL.
 * The fragment (`#...`) is not part of the query params.
 */
export function getQueryParamEntriesFromUrl(url: string) {
    const { urlWithoutFragment } = splitUrlFragment(url);

    if (!urlWithoutFragment.includes("?")) {
        return [];
    }

    return urlWithoutFragment
        .substring(urlWithoutFragment.indexOf("?") + 1)
        .split("&")
        .filter((param) => param != "")
        .map((param): [string, string] => {
            const indexOfSeparator = param.indexOf("=");

            return indexOfSeparator < 0
                ? [param, ""]
                : [
                      param.substring(0, indexOfSeparator),
                      param.substring(indexOfSeparator + 1),
                  ];
        });
}
