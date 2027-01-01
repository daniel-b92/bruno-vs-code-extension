import { describe, it, expect } from "@jest/globals";
import { getQueryParamsFromUrl } from "./getQueryParamsFromUrl";

describe("getQueryParamsFromUrl", () => {
    it("returns the query params of a URL without a fragment", () => {
        expect(
            Array.from(
                getQueryParamsFromUrl("https://example.com?a=1&b=2")!.entries(),
            ),
        ).toEqual([
            ["a", "1"],
            ["b", "2"],
        ]);
    });

    it("does not read the fragment as part of the last query param", () => {
        expect(
            Array.from(
                getQueryParamsFromUrl("https://example.com?a=1#top")!.entries(),
            ),
        ).toEqual([["a", "1"]]);
    });

    it("does not read query params behind the fragment", () => {
        expect(getQueryParamsFromUrl("https://example.com#top?a=1")).toBe(
            undefined,
        );
        expect(
            Array.from(
                getQueryParamsFromUrl(
                    "https://example.com?a=1#top?b=2",
                )!.entries(),
            ),
        ).toEqual([["a", "1"]]);
    });

    it("returns undefined for a URL with a fragment but without query params", () => {
        expect(getQueryParamsFromUrl("https://example.com#top")).toBe(
            undefined,
        );
    });

    it("does not treat an encoded '#' as the start of the fragment", () => {
        expect(
            Array.from(
                getQueryParamsFromUrl(
                    "https://example.com?a=b%23c#top",
                )!.entries(),
            ),
        ).toEqual([["a", "b#c"]]);
    });
});
