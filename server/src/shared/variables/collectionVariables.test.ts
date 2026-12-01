import { describe, expect, it } from "@jest/globals";
import {
    BrunoCollectionSettingsFile,
    BrunoRequestFile,
    CollectionDirectory,
    CollectionFormat,
} from "@global_shared";
import { getHoverText } from "@global_shared/_testingUtils";
import {
    CURSOR,
    requestCompletions,
    requestHover,
    TestFile,
    toTestFile,
} from "../_testingUtils/languageRequestTestUtils";

describe.each([
    [CollectionFormat.Bru, "collection.bru"],
    [CollectionFormat.Yaml, "opencollection.yml"],
])(
    "variables of the collection settings in %s collections",
    (format, settingsFileName) => {
        const settingsPath = `/collection/${settingsFileName}`;

        it.each([
            "getCollectionVar",
            "hasCollectionVar",
            "setCollectionVar",
            "deleteCollectionVar",
        ])("are completed for bru.%s", async (functionName) => {
            const result = await requestCompletions(
                format,
                request(`bru.${functionName}("${CURSOR}");`),
                [settingsDirectory()],
            );

            expect(result?.map(({ label }) => label)).toEqual(["tenant"]);
        });

        it("are marked as overwritten when completing bru.setCollectionVar", async () => {
            const result = await requestCompletions(
                format,
                request(`bru.setCollectionVar("${CURSOR}", "x");`),
                [settingsDirectory()],
            );

            expect(result?.[0].detail).toContain("Will overwrite");
        });

        it.each([
            "getCollectionVar",
            "hasCollectionVar",
            "setCollectionVar",
            "deleteCollectionVar",
        ])("show their definition when hovering bru.%s", (functionName) => {
            const hoverText = getHoverText(
                requestHover(
                    format,
                    request(`bru.${functionName}("ten${CURSOR}ant");`),
                    [settingsDirectory()],
                ),
            );

            expect(hoverText).toContain("Static scripting variable references");
            // The settings are stored in the root directory, relative to which the request is `..`.
            expect(hoverText).toContain(
                format == CollectionFormat.Bru
                    ? "| `..` | `vars:pre-request` |"
                    : "| `..` | `request.variables` |",
            );
        });

        it("are not completed for bru.getFolderVar", async () => {
            const result = await requestCompletions(
                format,
                request(`bru.getFolderVar("${CURSOR}");`),
                [settingsDirectory()],
            );

            expect(result?.map(({ label }) => label)).toEqual([]);
        });

        it("list the reads in requests when hovering their definition", () => {
            const hoverText = getHoverText(
                requestHover(format, settingsFile(`ten${CURSOR}ant`), [
                    settingsDirectory(),
                    request('bru.getCollectionVar("tenant");'),
                ]),
            );

            expect(hoverText).toContain("Dynamic references");
            expect(hoverText).toContain(
                `| \`../request.${format == CollectionFormat.Bru ? "bru" : "yml"}\` |`,
            );
        });

        function settingsContent(variableName: string) {
            return format == CollectionFormat.Bru
                ? `vars:pre-request {
  ${variableName}: acme
}
`
                : `request:
  variables:
    - name: ${variableName}
      value: acme
`;
        }

        function settingsFile(variableName: string) {
            return toTestFile({
                item: new BrunoCollectionSettingsFile(settingsPath),
                content: settingsContent(variableName),
            });
        }

        /** The additional data of the collection settings are stored in the root directory. */
        function settingsDirectory(): TestFile {
            return {
                item: new CollectionDirectory("/collection", settingsPath),
                content: settingsContent("tenant"),
            };
        }

        function request(code: string) {
            const isBru = format == CollectionFormat.Bru;

            return toTestFile({
                item: new BrunoRequestFile(
                    `/collection/request.${isBru ? "bru" : "yml"}`,
                    1,
                ),
                content: isBru
                    ? `script:pre-request {
  ${code}
}
`
                    : `runtime:
  scripts:
    - type: before-request
      code: |
        ${code}
`,
            });
        }
    },
);
