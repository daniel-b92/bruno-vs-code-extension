import { describe, expect, it } from "@jest/globals";
import {
    Block,
    BrunoFileType,
    ItemType,
    Position,
    Range,
    RequestFileBlockName,
    TextDocumentHelper,
    VariableReferenceType,
    VariableScopeSectionKind,
} from "../../..";
import { getVariableScopeSectionsFromBlocks } from "./getVariableScopeSectionsFromBlocks";
import { parseBruFile } from "./parseBruFile";

describe("getVariableScopeSectionsFromBlocks", () => {
    it.each([
        [
            RequestFileBlockName.PreRequestScript,
            VariableScopeSectionKind.PreRequestScript,
        ],
        [
            RequestFileBlockName.PostResponseScript,
            VariableScopeSectionKind.PostResponseScript,
        ],
        [RequestFileBlockName.Tests, VariableScopeSectionKind.Tests],
        [
            RequestFileBlockName.GrpcBeforeCallStartScript,
            VariableScopeSectionKind.GrpcBeforeCallStartScript,
        ],
        [
            RequestFileBlockName.GrpcBeforeMessageSendScript,
            VariableScopeSectionKind.GrpcBeforeMessageSendScript,
        ],
        [
            RequestFileBlockName.GrpcAfterMessageReceiveScript,
            VariableScopeSectionKind.GrpcAfterMessageReceiveScript,
        ],
        [
            RequestFileBlockName.GrpcAfterCallEndScript,
            VariableScopeSectionKind.GrpcAfterCallEndScript,
        ],
        [
            RequestFileBlockName.PreRequestVars,
            VariableScopeSectionKind.PreRequestVars,
        ],
        [
            RequestFileBlockName.PostResponseVars,
            VariableScopeSectionKind.PostResponseVars,
        ],
        [RequestFileBlockName.Assertions, VariableScopeSectionKind.Assertions],
        [RequestFileBlockName.Docs, VariableScopeSectionKind.NoVariableSupport],
        [RequestFileBlockName.Meta, VariableScopeSectionKind.NoVariableSupport],
        [
            RequestFileBlockName.Settings,
            VariableScopeSectionKind.NoVariableSupport,
        ],
        [RequestFileBlockName.Headers, VariableScopeSectionKind.Request],
    ])("maps block '%s' to the matching kind", (name, expectedKind) => {
        const [section] = getVariableScopeSectionsFromBlocks([
            createBlock(name),
        ]);

        expect(section.kind).toBe(expectedKind);
        expect(section.name).toBe(name);
    });

    it("takes over the content range and the variable references", () => {
        const contentRange = new Range(new Position(1, 0), new Position(2, 5));
        const variableReferences = [
            {
                variableName: "a",
                variableNameRange: contentRange,
            },
        ] as Block["variableReferences"];

        const [section] = getVariableScopeSectionsFromBlocks([
            {
                ...createBlock(RequestFileBlockName.Headers),
                contentRange,
                variableReferences,
            },
            createBlock(RequestFileBlockName.Meta),
        ]);

        expect(section.range).toBe(contentRange);
        expect(section.variableReferences).toBe(variableReferences);
    });

    it("uses an empty list for blocks without variable references", () => {
        const [section] = getVariableScopeSectionsFromBlocks([
            createBlock(RequestFileBlockName.Docs),
        ]);

        expect(section.variableReferences).toEqual([]);
    });

    it("finds 'bru.*' calls on the left side of active assertions, but not on the right side", () => {
        const section = parseSection(
            BrunoFileType.RequestFile,
            `assert {
  bru.getRequestVar("userId"): eq bru.getVar("ignored")
  ~bru.getVar("disabled"): eq 1
  res.status: eq {{status}}
}
`,
        );

        expect(section.variableReferences).toEqual([
            expect.objectContaining({
                variableName: "status",
                referenceType: VariableReferenceType.Read,
            }),
            expect.objectContaining({
                variableName: "userId",
                variableNameRange: new Range(
                    new Position(1, 21),
                    new Position(1, 27),
                ),
                referenceType: VariableReferenceType.Read,
            }),
        ]);
        expect(section.expressionRanges).toEqual([
            new Range(new Position(1, 2), new Position(1, 29)),
            new Range(new Position(3, 2), new Position(3, 12)),
        ]);
    });

    it("finds 'bru.*' calls in active assertions that have no ':' yet", () => {
        const section = parseSection(
            BrunoFileType.RequestFile,
            `assert {
  bru.getVar("typing")
  ~bru.getVar("disabled")
}
`,
        );

        expect(section.variableReferences).toEqual([
            expect.objectContaining({
                variableName: "typing",
                variableNameRange: new Range(
                    new Position(1, 14),
                    new Position(1, 20),
                ),
            }),
        ]);
        expect(section.expressionRanges).toEqual([
            new Range(new Position(1, 0), new Position(1, 22)),
        ]);
    });

    it.each([
        BrunoFileType.RequestFile,
        BrunoFileType.FolderSettingsFile,
        BrunoFileType.CollectionSettingsFile,
    ])(
        "finds 'bru.*' calls in single-line and multi-line values of active post-response vars (%s)",
        (itemType) => {
            const section = parseSection(
                itemType,
                `vars:post-response {
  single: bru.getVar("a") + res.body
  multi: '''
    bru.setVar("b", 1);
    bru.getVar("c")
  '''
  ~off: bru.getVar("disabled")
  template: {{notRead}}
}
`,
            );

            // The write references of the keys are followed by the ones of the expressions.
            expect(
                section.variableReferences.map((r) => r.variableName),
            ).toEqual(["single", "multi", "template", "a", "b", "c"]);
            expect(
                section.variableReferences
                    .slice(3)
                    .map(({ referenceType, variableNameRange: { start } }) => ({
                        referenceType,
                        line: start.line,
                        character: start.character,
                    })),
            ).toEqual([
                {
                    referenceType: VariableReferenceType.Read,
                    line: 1,
                    character: 22,
                },
                {
                    referenceType: VariableReferenceType.Write,
                    line: 3,
                    character: 16,
                },
                {
                    referenceType: VariableReferenceType.Read,
                    line: 4,
                    character: 16,
                },
            ]);
            expect(section.expressionRanges).toEqual([
                new Range(new Position(1, 10), new Position(1, 36)),
                new Range(new Position(3, 0), new Position(4, 19)),
                new Range(new Position(7, 12), new Position(7, 23)),
            ]);
        },
    );

    it("finds 'bru.*' calls in a multi-line value without closing quotes", () => {
        const section = parseSection(
            BrunoFileType.RequestFile,
            `vars:post-response {
  multi: '''
    bru.getVar("a")
}
`,
        );

        expect(section.variableReferences.map((r) => r.variableName)).toContain(
            "a",
        );
    });

    it("ignores 'bru.*' calls in assertions of settings files, since Bruno only supports assertions on requests", () => {
        const section = parseSection(
            BrunoFileType.FolderSettingsFile,
            `assert {
  bru.getVar("a"): eq 1
}
`,
        );

        expect(section.variableReferences).toEqual([]);
        expect(section.expressionRanges).toEqual([]);
    });
});

function parseSection(itemType: ItemType, content: string) {
    const [section] = getVariableScopeSectionsFromBlocks(
        parseBruFile(new TextDocumentHelper(content), itemType).blocks,
    );

    return section;
}

function createBlock(name: string): Block {
    const range = new Range(new Position(0, 0), new Position(0, 0));
    return { name, nameRange: range, content: "", contentRange: range };
}
