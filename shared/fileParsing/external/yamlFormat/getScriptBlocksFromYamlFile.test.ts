import { describe, it, expect } from "@jest/globals";
import { BrunoFileType, Position, Range, TextDocumentHelper } from "../../..";
import {
    getScriptBlocksFromYamlFile,
    YamlScriptBlockOptions,
} from "./getScriptBlocksFromYamlFile";
import { FileInfoType, ScriptType } from "./constants/sharedConstants";

describe("getScriptBlocksFromYamlFile", () => {
    it("returns raw lines (with indentation) of literal block scalars in request files", () => {
        const { blocks, requestType } = getBlocks(
            `info:
  name: test
  type: http
runtime:
  scripts:
    - type: before-request
      code: |-
        bru.setVar("a", 1);

        bru.setVar("b", 2);
    - type: tests
      code: |
        test("x", () => {});
`,
            BrunoFileType.RequestFile,
        );

        expect(requestType).toBe(FileInfoType.Http);
        expect(blocks).toHaveLength(2);
        expect(blocks[0]).toMatchObject({
            name: "scripts[0]:before-request",
            scriptType: ScriptType.BeforeRequest,
            content: `        bru.setVar("a", 1);\n\n        bru.setVar("b", 2);`,
        });
        expect(blocks[0].contentRange.start.line).toBe(7);
        expect(blocks[0].contentRange.end.line).toBe(9);
        expect(blocks[1].name).toBe("scripts[1]:tests");
        expect(blocks[1].content).toBe(`        test("x", () => {});`);
    });

    it("skips scripts that are not literal block scalars", () => {
        const { blocks } = getBlocks(
            `info:
  name: test
  type: http
runtime:
  scripts:
    - type: before-request
      code: "bru.setVar('a', 1);"
    - type: after-response
      code: bru.setVar('a', 1);
`,
            BrunoFileType.RequestFile,
        );

        expect(blocks).toHaveLength(0);
    });

    it("reads scripts from `request.scripts` for folder settings files", () => {
        const { blocks } = getBlocks(
            `info:
  name: folder
  type: folder
request:
  scripts:
    - type: after-response
      code: |-
        console.log(res.status);
`,
            BrunoFileType.FolderSettingsFile,
        );

        expect(blocks.map(({ name }) => name)).toEqual([
            "scripts[0]:after-response",
        ]);
    });

    it("returns no blocks for other file types", () => {
        const { blocks } = getBlocks(
            `info:
  type: app
`,
            BrunoFileType.AppFile,
        );

        expect(blocks).toHaveLength(0);
    });

    it("returns single-line plain scalars only if requested", () => {
        const content = `runtime:
  scripts:
    - type: before-request
      code: bru.setVar("a", 1); # comment
    - type: tests
      code: "bru.setVar('b', 1);"
`;

        expect(getBlocks(content, BrunoFileType.RequestFile).blocks).toEqual(
            [],
        );

        const { blocks } = getBlocks(content, BrunoFileType.RequestFile, {
            includeSingleLinePlainScalars: true,
        });

        expect(blocks).toEqual([
            expect.objectContaining({
                name: "scripts[0]:before-request",
                scriptType: ScriptType.BeforeRequest,
                content: 'bru.setVar("a", 1);',
                contentRange: new Range(
                    new Position(3, 12),
                    new Position(3, 31),
                ),
            }),
        ]);
    });

    describe("with the option `skipOtherSections`", () => {
        const requestFile = `info:
  name: test
  type: grpc
grpc:
  url: localhost:50051
  headers:
    - name: [unclosed
runtime:
  variables:
    - name: a
      value: 1
  scripts:
    - type: before-request
      code: |-
        bru.setVar("a", 1);
    - type: unknown
      code: |-
        ignored();
    - type: tests
      code: "not a literal block scalar"
    - type: tests
      code: |
        test("x", () => {});
`;
        const settingsFile = `info:
  name: folder
  type: folder
request:
  headers:
    - name: a
      value: b
  scripts:
    - type: after-response
      code: |-
        console.log(res.status);
`;

        it.each([
            { itemType: BrunoFileType.RequestFile, content: requestFile },
            {
                itemType: BrunoFileType.FolderSettingsFile,
                content: settingsFile,
            },
            {
                itemType: BrunoFileType.CollectionSettingsFile,
                content: settingsFile,
            },
            { itemType: BrunoFileType.AppFile, content: requestFile },
            { itemType: BrunoFileType.RequestFile, content: "" },
            { itemType: BrunoFileType.RequestFile, content: "runtime: 1\n" },
            {
                itemType: BrunoFileType.RequestFile,
                content: "runtime:\n  scripts: not a sequence\n",
            },
        ])("returns the same blocks for $itemType", ({ itemType, content }) => {
            expect(
                getBlocks(content, itemType, {
                    continueOnSyntaxErrors: true,
                    skipOtherSections: true,
                }),
            ).toEqual(
                getBlocks(content, itemType, {
                    continueOnSyntaxErrors: true,
                }),
            );
        });

        it("returns the request type and the scripts of a request file", () => {
            const { requestType, blocks } = getBlocks(
                requestFile,
                BrunoFileType.RequestFile,
                { continueOnSyntaxErrors: true, skipOtherSections: true },
            );

            expect(requestType).toBe(FileInfoType.Grpc);
            expect(blocks.map(({ name }) => name)).toEqual([
                "scripts[0]:before-request",
                "scripts[3]:tests",
            ]);
        });

        it("returns no blocks for a file with syntax errors unless they are ignored", () => {
            const content = "runtime:\n  scripts: [\n";

            expect(
                getBlocks(content, BrunoFileType.RequestFile, {
                    skipOtherSections: true,
                }).blocks,
            ).toEqual([]);
        });
    });
});

function getBlocks(
    content: string,
    itemType: BrunoFileType,
    options?: YamlScriptBlockOptions,
) {
    return getScriptBlocksFromYamlFile(
        new TextDocumentHelper(content),
        itemType,
        options,
    );
}
