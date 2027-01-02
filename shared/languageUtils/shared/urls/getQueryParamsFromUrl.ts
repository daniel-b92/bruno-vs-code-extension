import { splitUrlFragment } from "./splitUrlFragment";

export function getQueryParamsFromUrl(url: string) {
    const { urlWithoutFragment } = splitUrlFragment(url);

    if (!urlWithoutFragment.includes("?")) {
        return undefined;
    }

    return new URLSearchParams(
        urlWithoutFragment.substring(urlWithoutFragment.indexOf("?")),
    );
}
