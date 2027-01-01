import { describe, it, expect } from "@jest/globals";
import { escapeMarkdown } from "./markdown";

describe("escapeMarkdown", () => {
    it("prevents URLs from being turned into links", () => {
        expect(escapeMarkdown("redirects to https://a.test/b_c")).toBe(
            "redirects to https\\://a\\.test/b\\_c",
        );
    });

    it("removes surrounding whitespace, so that the text can be shown in bold", () => {
        expect(escapeMarkdown(" is ok \n")).toBe("is ok");
    });
});
