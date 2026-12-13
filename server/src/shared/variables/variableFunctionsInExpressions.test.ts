import { describe, expect, it } from "@jest/globals";
import { BrunoRequestFile, CollectionFormat } from "@global_shared";
import { absolutePath, getHoverText } from "@global_shared/_testingUtils";
import {
    CURSOR,
    requestCompletions,
    requestHover,
    toTestFile,
} from "../_testingUtils/languageRequestTestUtils";

/** Bruno runs the post-response script before evaluating the assertions and running the tests. */
describe("variables that are set in a post-response script", () => {
    it.each([
        [
            CollectionFormat.Bru,
            bruRequest(`script:post-response {
  bru.setVar("to${CURSOR}ken", 1);
}

tests {
  bru.getVar("token");
}
`),
            "tests",
        ],
        [
            CollectionFormat.Yaml,
            yamlRequest(`runtime:
  scripts:
    - type: after-response
      code: |
        bru.setVar("to${CURSOR}ken", 1);
    - type: tests
      code: |
        bru.getVar("token");
`),
            "scripts[1]:tests",
        ],
        [
            CollectionFormat.Bru,
            bruRequest(`script:post-response {
  bru.setVar("to${CURSOR}ken", 1);
}

assert {
  bru.getVar("token"): eq 1
}
`),
            "assert",
        ],
        [
            CollectionFormat.Yaml,
            yamlRequest(`runtime:
  scripts:
    - type: after-response
      code: |
        bru.setVar("to${CURSOR}ken", 1);
  assertions:
    - expression: bru.getVar("token")
      operator: eq
      value: "1"
`),
            "runtime.assertions",
        ],
    ])(
        "lists the reads later in the same file in the hover (%s format, %#)",
        (format, request, sectionName) => {
            const hoverText = getHoverText(requestHover(format, request));

            expect(hoverText).toContain("Dynamic references");
            expect(hoverText).toContain(sectionName);
        },
    );
});

describe("completions for the name of a 'set-variable' action", () => {
    it("offers variables that are only set via 'bru.setVar' in the expression of another action", async () => {
        const request = yamlRequest(`runtime:
  actions:
    - type: set-variable
      phase: after-response
      selector:
        expression: bru.setVar("token", 1)
      variable:
        name: first
    - type: set-variable
      phase: after-response
      variable:
        name: ${CURSOR}
`);
        const reader = toTestFile({
            item: new BrunoRequestFile(
                absolutePath("collection/reader.yml"),
                2,
            ),
            content: `runtime:
  scripts:
    - type: before-request
      code: |
        bru.getVar("token");
`,
        });

        const result = await requestCompletions(
            CollectionFormat.Yaml,
            request,
            [reader],
        );

        expect(result?.map(({ label }) => label.trim())).toContain("token");
    });
});

function bruRequest(content: string) {
    return toTestFile({
        item: new BrunoRequestFile(absolutePath("collection/request.bru"), 1),
        content,
    });
}

function yamlRequest(content: string) {
    return toTestFile({
        item: new BrunoRequestFile(absolutePath("collection/request.yml"), 1),
        content,
    });
}
