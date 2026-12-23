import { describe, it, expect } from "@jest/globals";
import { codeBlock, escapeMarkdown } from "./markdown";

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

describe("codeBlock", () => {
    it("works for contents with a very large number of backticks", () => {
        const content = "`a`` ".repeat(200_000);

        expect(codeBlock(content)).toBe(`\`\`\`\n${content}\n\`\`\``);
    });
});
