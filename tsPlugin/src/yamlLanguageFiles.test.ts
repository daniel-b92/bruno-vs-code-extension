import { describe, it, expect } from "@jest/globals";
import * as ts from "typescript/lib/tsserverlibrary";
import {
    createLanguageServiceWithPlugin,
    getDiagnosticTexts,
} from "./_testingUtils";

// VS Code uses the language `yaml` for all these files, so the Typescript server gets them as well.
describe("files with other extensions of the language `yaml`", () => {
    const collectionFiles = {
        "/collection/opencollection.yml": "opencollection: 1.0.0\n",
    };
    const fileNames = [
        "CITATION.cff",
        "config.eyaml",
        "config.eyml",
        "Example.YAML-tmLanguage",
        "Example.yaml-tmPreferences",
        "Example.yaml-tmTheme",
        "config.winget",
        "config.YML",
        "config.Yaml",
    ].flatMap((name) => [`/collection/${name}`, `/other/${name}`]);
    // Parsed as code, this would result in errors and unused labels.
    const content = `cff-version: 1.2.0
message: Please cite it as below.
authors:
  - family-names: Doe
    given-names: Jane
runtime:
  scripts:
    - type: tests
      code: |-
        const unused = 1;
title: My Software
`;

    it.each(fileNames)(
        "does not report any diagnostics for `%s`",
        (fileName) => {
            const languageService = createLanguageService(fileName);

            expect(
                getDiagnosticTexts(languageService, fileName, content),
            ).toEqual([]);
            expect(languageService.getSuggestionDiagnostics(fileName)).toEqual(
                [],
            );
        },
    );

    // The edits would be computed for the masked content.
    it.each(fileNames)("does not format `%s`", (fileName) => {
        expect(
            createLanguageService(fileName).getFormattingEditsForDocument(
                fileName,
                ts.getDefaultFormatCodeSettings(),
            ),
        ).toEqual([]);
    });

    function createLanguageService(fileName: string) {
        return createLanguageServiceWithPlugin({
            ...collectionFiles,
            [fileName]: content,
        });
    }
});
