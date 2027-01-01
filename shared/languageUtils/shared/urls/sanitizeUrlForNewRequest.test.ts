import { describe, it, expect } from "@jest/globals";
import { sanitizeUrlForNewRequest } from "./sanitizeUrlForNewRequest";

describe("sanitizeUrlForNewRequest", () => {
    it("keeps a valid URL unchanged", () => {
        expect(sanitizeUrlForNewRequest("{{host}}/:id?a=1&flag&b={{x}}")).toBe(
            "{{host}}/:id?a=1&flag&b={{x}}",
        );
    });

    it("removes line breaks", () => {
        expect(sanitizeUrlForNewRequest("https://a\n}\r\nfoo {")).toBe(
            "https://a}foo {",
        );
    });

    it("trims query param names and values", () => {
        expect(sanitizeUrlForNewRequest("https://a?a= 1 & b =2")).toBe(
            "https://a?a=1&b=2",
        );
    });

    it("keeps the fragment of the URL", () => {
        expect(sanitizeUrlForNewRequest("https://a?b=1#top")).toBe(
            "https://a?b=1#top",
        );
        expect(sanitizeUrlForNewRequest("https://a#top")).toBe("https://a#top");
        // A '?' behind the '#' belongs to the fragment, so there are no query params to sanitize.
        expect(sanitizeUrlForNewRequest("https://a#top?b=1")).toBe(
            "https://a#top?b=1",
        );
    });

    it("keeps the fragment when query params are trimmed or dropped", () => {
        expect(sanitizeUrlForNewRequest("https://a?b= 1 #top")).toBe(
            "https://a?b=1#top",
        );
        expect(sanitizeUrlForNewRequest("https://a?=foo&b:c=1#top")).toBe(
            "https://a#top",
        );
    });

    it("drops query params with an empty name or a name containing a colon", () => {
        expect(sanitizeUrlForNewRequest("https://a?=foo&a:b=1&c=2")).toBe(
            "https://a?c=2",
        );
        expect(sanitizeUrlForNewRequest("https://a?=foo")).toBe("https://a");
    });
});
