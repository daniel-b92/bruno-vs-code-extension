import { describe, expect, it } from "@jest/globals";
import {
    BrunoFileType,
    BrunoVariableType,
    Position,
    Range,
    TextDocumentHelper,
    VariableAvailabilityScopes,
    VariableReferenceType,
    VariableScopeSection,
    VariableScopeSectionKind,
} from "../../..";
import { getVariableScopeSectionsFromYamlFile } from "./getVariableScopeSectionsFromYamlFile";

describe("getVariableScopeSectionsFromYamlFile", () => {
    it("creates sections with the matching kinds for a request file", () => {
        const sections = getSections(
            BrunoFileType.RequestFile,
            `info:
  name: test
http:
  method: GET
  url: "{{baseUrl}}/path"
runtime:
  variables:
    - name: first
      value: "1"
  actions:
    - type: set-variable
      phase: after-response
      variable:
        name: second
  assertions:
    - expression: res.body
      operator: eq
      value: "{{expected}}"
docs: |
  {{notAReference}}
`,
        );

        expect(sections.map(({ name, kind }) => ({ name, kind }))).toEqual([
            { name: "info", kind: VariableScopeSectionKind.NoVariableSupport },
            { name: "http", kind: VariableScopeSectionKind.Request },
            {
                name: "runtime.variables",
                kind: VariableScopeSectionKind.PreRequestVars,
            },
            {
                name: "runtime.actions",
                kind: VariableScopeSectionKind.PostResponseVars,
            },
            {
                name: "runtime.assertions",
                kind: VariableScopeSectionKind.Assertions,
            },
            { name: "docs", kind: VariableScopeSectionKind.NoVariableSupport },
        ]);
    });

    it("finds read references in single-line scalars", () => {
        const sections = getSections(
            BrunoFileType.RequestFile,
            `http:
  method: GET
  url: "{{baseUrl}}/path"
  headers:
    - name: a
      value: plain-{{token}}
`,
        );

        const references = findSection(sections, "http").variableReferences;

        expect(references.map((r) => r.variableName)).toEqual([
            "baseUrl",
            "token",
        ]);
        expect(references[0]).toMatchObject({
            referenceType: VariableReferenceType.Read,
            variableType: BrunoVariableType.Unknown,
        });
        expect(references[0].variableNameRange.start).toMatchObject({
            line: 2,
            character: 10,
        });
        expect(references[1].variableNameRange.start).toMatchObject({
            line: 5,
            character: 21,
        });
    });

    it("finds read references in multi-line plain and quoted scalars", () => {
        const sections = getSections(
            BrunoFileType.RequestFile,
            `http:
  method: GET
  url: "{{first}}/some
    /{{second}}"
  headers:
    - name: a
      value: plain
        {{third}}
`,
        );

        const references = findSection(sections, "http").variableReferences;

        expect(
            references.map(
                ({ variableName, variableNameRange: { start } }) => ({
                    variableName,
                    line: start.line,
                    character: start.character,
                }),
            ),
        ).toEqual([
            { variableName: "first", line: 2, character: 10 },
            { variableName: "second", line: 3, character: 7 },
            { variableName: "third", line: 7, character: 10 },
        ]);
    });

    it("ignores references in quoted scalars when escape sequences make the value differ from the text", () => {
        const sections = getSections(
            BrunoFileType.RequestFile,
            `http:
  method: GET
  url: "\\x7b\\x7bescaped}}"
  headers:
    - name: a
      value: "{{normal}}"
`,
        );

        expect(
            findSection(sections, "http").variableReferences.map(
                (r) => r.variableName,
            ),
        ).toEqual(["normal"]);
    });

    it("finds read references in values of variables, in addition to the write references", () => {
        const sections = getSections(
            BrunoFileType.RequestFile,
            `runtime:
  variables:
    - name: first
      value: "{{other}}"
`,
        );

        expect(
            findSection(sections, "runtime.variables").variableReferences.map(
                ({ variableName, referenceType }) => ({
                    variableName,
                    referenceType,
                }),
            ),
        ).toEqual([
            {
                variableName: "first",
                referenceType: VariableReferenceType.Write,
            },
            {
                variableName: "other",
                referenceType: VariableReferenceType.Read,
            },
        ]);
    });

    it("finds read references in block scalars", () => {
        const sections = getSections(
            BrunoFileType.RequestFile,
            `http:
  method: POST
  url: http://localhost
  body:
    type: json
    data: |
      {"a": "{{value}}"}
`,
        );

        const references = findSection(sections, "http").variableReferences;

        expect(references.map((r) => r.variableName)).toEqual(["value"]);
        expect(references[0].variableNameRange.start).toMatchObject({
            line: 6,
            character: 15,
        });
    });

    it("finds write references for variables and actions that set variables", () => {
        const sections = getSections(
            BrunoFileType.RequestFile,
            `runtime:
  variables:
    - name: first
      value: "1"
    - name: disabledVar
      value: x
      disabled: true
  actions:
    - type: set-variable
      phase: after-response
      selector:
        expression: res.body.id
        method: jsonq
      variable:
        name: second
        scope: runtime
`,
        );

        expect(
            findSection(sections, "runtime.variables").variableReferences,
        ).toEqual([
            expect.objectContaining({
                variableName: "first",
                referenceType: VariableReferenceType.Write,
                variableType: BrunoVariableType.Request,
                scope: VariableAvailabilityScopes.PreRequestScriptForOwnItemAndDescendants,
            }),
        ]);
        expect(
            findSection(sections, "runtime.actions").variableReferences,
        ).toEqual([
            expect.objectContaining({
                variableName: "second",
                referenceType: VariableReferenceType.Write,
                variableType: BrunoVariableType.Runtime,
            }),
        ]);
        expect(
            findSection(sections, "runtime.actions").variableReferences[0]
                .scope,
        ).toBeUndefined();
    });

    it("creates sections for scripts defined as literal block scalars", () => {
        const sections = getSections(
            BrunoFileType.RequestFile,
            `runtime:
  scripts:
    - type: before-request
      code: |
        bru.setVar("a", 1);
    - type: after-response
      code: |
        bru.getVar("a");
    - type: tests
      code: |
        bru.getEnvVar("b");
`,
        );

        expect(
            sections.map(({ kind, variableReferences }) => ({
                kind,
                variables: variableReferences.map((r) => r.variableName),
            })),
        ).toEqual([
            {
                kind: VariableScopeSectionKind.PreRequestScript,
                variables: ["a"],
            },
            {
                kind: VariableScopeSectionKind.PostResponseScript,
                variables: ["a"],
            },
            { kind: VariableScopeSectionKind.Tests, variables: ["b"] },
        ]);
    });

    it("creates sections for scripts defined as single-line plain scalars", () => {
        const sections = getSections(
            BrunoFileType.RequestFile,
            `runtime:
  scripts:
    - type: before-request
      code: bru.setVar("a", 1); # comment
    - type: tests
      code: "bru.getEnvVar('quoted');"
`,
        );

        expect(sections).toHaveLength(1);
        expect(sections[0].kind).toBe(
            VariableScopeSectionKind.PreRequestScript,
        );
        expect(sections[0].variableReferences).toEqual([
            expect.objectContaining({
                variableName: "a",
                variableNameRange: new Range(
                    new Position(3, 24),
                    new Position(3, 25),
                ),
            }),
        ]);
    });

    it("uses the folder variable type for settings files", () => {
        const sections = getSections(
            BrunoFileType.FolderSettingsFile,
            `info:
  name: folder
  type: folder
request:
  headers:
    - name: h
      value: "{{headerValue}}"
  variables:
    - name: folderVar
      value: x
`,
        );

        expect(sections.map(({ name }) => name)).toEqual([
            "info",
            "request.headers",
            "request.variables",
        ]);
        expect(
            findSection(sections, "request.headers").variableReferences.map(
                (r) => r.variableName,
            ),
        ).toEqual(["headerValue"]);
        expect(
            findSection(sections, "request.variables").variableReferences[0]
                .variableType,
        ).toBe(BrunoVariableType.Folder);
    });

    it("uses the collection variable type for collection settings files", () => {
        const sections = getSections(
            BrunoFileType.CollectionSettingsFile,
            `request:
  variables:
    - name: collectionVar
      value: x
`,
        );

        expect(
            findSection(sections, "request.variables").variableReferences[0]
                .variableType,
        ).toBe(BrunoVariableType.Collection);
    });

    it("tolerates syntax errors in other parts of the document", () => {
        const sections = getSections(
            BrunoFileType.RequestFile,
            `http:
  url: "{{baseUrl}}"
  method: [
`,
        );

        expect(sections.length).toBeGreaterThan(0);
    });

    it("finds 'bru.*' calls in the expressions of active assertions", () => {
        const section = findSection(
            getSections(
                BrunoFileType.RequestFile,
                `runtime:
  assertions:
    - expression: bru.getVar("plain")
    - expression: 'bru.getVar("singleQuoted")'
    - expression: "bru.getVar('doubleQuoted')"
    - expression: |-
        bru.getVar("block")
    - expression: "bru.getVar(\\"escaped\\")"
    - expression: >-
        bru.getVar("folded")
    - expression: bru.getVar("disabled")
      disabled: true
    - expression: res.body
      value: bru.getVar("expectedValue")
`,
            ),
            "runtime.assertions",
        );

        expect(
            section.variableReferences.map(
                ({ variableName, variableNameRange: { start } }) => ({
                    variableName,
                    line: start.line,
                    character: start.character,
                }),
            ),
        ).toEqual([
            { variableName: "plain", line: 2, character: 30 },
            { variableName: "singleQuoted", line: 3, character: 31 },
            { variableName: "doubleQuoted", line: 4, character: 31 },
            { variableName: "block", line: 6, character: 20 },
        ]);
    });

    it.each([
        [BrunoFileType.RequestFile, "runtime"],
        [BrunoFileType.FolderSettingsFile, "request"],
        [BrunoFileType.CollectionSettingsFile, "request"],
    ])(
        "finds 'bru.*' calls in the selector expressions of active 'set-variable' actions (%s)",
        (itemType, containerKey) => {
            const section = findSection(
                getSections(
                    itemType,
                    `${containerKey}:
  actions:
    - type: set-variable
      selector:
        expression: bru.getVar("read") + bru.setVar("written", 1)
      variable:
        name: target
    - type: other-action
      selector:
        expression: bru.getVar("otherType")
    - type: set-variable
      disabled: true
      selector:
        expression: bru.getVar("disabled")
`,
                ),
                `${containerKey}.actions`,
            );

            expect(
                section.variableReferences.map(
                    ({ variableName, referenceType }) => ({
                        variableName,
                        referenceType,
                    }),
                ),
            ).toEqual([
                {
                    variableName: "target",
                    referenceType: VariableReferenceType.Write,
                },
                {
                    variableName: "read",
                    referenceType: VariableReferenceType.Read,
                },
                {
                    variableName: "written",
                    referenceType: VariableReferenceType.Write,
                },
            ]);
        },
    );

    it("ignores 'bru.*' calls in assertions of settings files, since Bruno only supports assertions on requests", () => {
        const section = findSection(
            getSections(
                BrunoFileType.FolderSettingsFile,
                `request:
  assertions:
    - expression: bru.getVar("a")
`,
            ),
            "request.assertions",
        );

        expect(section.variableReferences).toEqual([]);
        expect(section.expressionRanges).toEqual([]);
    });

    it("returns no sections for unsupported file types", () => {
        expect(
            getSections(BrunoFileType.EnvironmentFile, "name: test\n"),
        ).toEqual([]);
    });
});

function getSections(fileType: BrunoFileType, content: string) {
    return getVariableScopeSectionsFromYamlFile(
        new TextDocumentHelper(content),
        fileType,
    );
}

function findSection(sections: VariableScopeSection[], name: string) {
    const section = sections.find((s) => s.name == name);
    if (!section) {
        throw new Error(`Section '${name}' not found.`);
    }
    return section;
}
