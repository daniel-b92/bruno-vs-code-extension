import { describe, it, expect } from "@jest/globals";
import { codeBlock } from "./markdown";

describe("codeBlock", () => {
    it("works for contents with a very large number of backticks", () => {
        const content = "`a`` ".repeat(200_000);

        expect(codeBlock(content)).toBe(`\`\`\`\n${content}\n\`\`\``);
    });
});
