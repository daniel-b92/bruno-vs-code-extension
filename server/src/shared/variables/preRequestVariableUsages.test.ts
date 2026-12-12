import { describe, expect, it } from "@jest/globals";
import { BrunoRequestFile, CollectionFormat } from "@global_shared";
import { getHoverText } from "@global_shared/_testingUtils";
import {
    CURSOR,
    requestCompletions,
    requestHover,
    toTestFile,
} from "../_testingUtils/languageRequestTestUtils";

describe.each([
    [CollectionFormat.Bru, "vars:pre-request"],
    [CollectionFormat.Yaml, "runtime.variables"],
])(
    "pre-request variable usages in scripts of %s requests",
    (format, preRequestVarsSectionName) => {
        it("lists the usage in the pre-request variables in the hover for a write in a pre-request script", () => {
            const text = getHoverText(
                requestHover(
                    format,
                    requestWithScriptAndPreRequestVars(
                        format,
                        "before-request",
                        `bru.setVar("to${CURSOR}ken", "1");`,
                    ),
                ),
            );

            expect(text).toContain("Dynamic references");
            expect(text).toContain(preRequestVarsSectionName);
        });

        it("suggests the variable of the pre-request variables for the name in a write in a pre-request script", async () => {
            const result = await requestCompletions(
                format,
                requestWithScriptAndPreRequestVars(
                    format,
                    "before-request",
                    `bru.setVar("${CURSOR}", "1");`,
                ),
            );

            expect(result?.map(({ label }) => label)).toContain("token");
        });

        it("neither lists the usage in the pre-request variables in the hover nor suggests the variable for a write in a post-response script", async () => {
            const hoverText = getHoverText(
                requestHover(
                    format,
                    requestWithScriptAndPreRequestVars(
                        format,
                        "after-response",
                        `bru.setVar("to${CURSOR}ken", "1");`,
                    ),
                ),
            );

            expect(hoverText).not.toContain(preRequestVarsSectionName);

            const result = await requestCompletions(
                format,
                requestWithScriptAndPreRequestVars(
                    format,
                    "after-response",
                    `bru.setVar("${CURSOR}", "1");`,
                ),
            );

            expect(result?.map(({ label }) => label)).not.toContain("token");
        });
    },
);

function requestWithScriptAndPreRequestVars(
    format: CollectionFormat,
    scriptType: "before-request" | "after-response",
    code: string,
) {
    return toTestFile({
        item: new BrunoRequestFile(
            format == CollectionFormat.Bru
                ? "/collection/request.bru"
                : "/collection/request.yml",
        ),
        content:
            format == CollectionFormat.Bru
                ? `script:${scriptType == "before-request" ? "pre-request" : "post-response"} {\n  ${code}\n}\n\nvars:pre-request {\n  url: {{token}}/api\n}\n`
                : `runtime:\n  scripts:\n    - type: ${scriptType}\n      code: |\n        ${code}\n  variables:\n    - name: url\n      value: "{{token}}/api"\n`,
    });
}
