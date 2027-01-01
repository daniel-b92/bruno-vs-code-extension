import { describe, it, expect } from "@jest/globals";
import { getQueryParamEntriesFromUrl } from "./getQueryParamEntriesFromUrl";

describe("getQueryParamEntriesFromUrl", () => {
    it("returns the query params as they are written in the URL", () => {
        expect(
            getQueryParamEntriesFromUrl("https://example.com?a=b%20c&flag"),
        ).toEqual([
            ["a", "b%20c"],
            ["flag", ""],
        ]);
    });

    it("does not read the fragment as part of the last query param", () => {
        expect(
            getQueryParamEntriesFromUrl("https://example.com?a=1&b=2#top"),
        ).toEqual([
            ["a", "1"],
            ["b", "2"],
        ]);
    });

    it("does not read query params behind the fragment", () => {
        expect(
            getQueryParamEntriesFromUrl("https://example.com#top?a=1"),
        ).toEqual([]);
        expect(
            getQueryParamEntriesFromUrl("https://example.com?a=1#top&b=2"),
        ).toEqual([["a", "1"]]);
    });

    it("returns no params for a URL with a fragment but without query params", () => {
        expect(getQueryParamEntriesFromUrl("https://example.com#top")).toEqual(
            [],
        );
    });
});
