import { describe, it, expect } from "@jest/globals";
import { splitUrlFragment } from "./splitUrlFragment";

describe("splitUrlFragment", () => {
    it("splits off the fragment including the '#'", () => {
        expect(splitUrlFragment("https://example.com?a=1#top")).toEqual({
            urlWithoutFragment: "https://example.com?a=1",
            fragment: "#top",
        });
        expect(splitUrlFragment("https://example.com#top?a=1")).toEqual({
            urlWithoutFragment: "https://example.com",
            fragment: "#top?a=1",
        });
    });

    it("returns an empty fragment for a URL without one", () => {
        expect(splitUrlFragment("https://example.com?a=1")).toEqual({
            urlWithoutFragment: "https://example.com?a=1",
            fragment: "",
        });
    });
});
