import { describe, it, expect } from "@jest/globals";
import {
    BrunoFileType,
    CollectionFormat,
    EnvironmentFileTopLevelField,
    Position,
    TextDocumentHelper,
    parseBruFile,
} from "@global_shared";
import { createCollectionWithEnvironments } from "@global_shared/_testingUtils";
import { CancellationToken, TextEdit } from "vscode-languageserver";
import { getCompletionsForPositionOutsideOfBlocks } from "./getCompletionsForPositionOutsideOfBlocks";
import { LanguageFeatureBaseRequest, TypedCollection } from "../../shared";

describe("getCompletionsForPositionOutsideOfBlocks", () => {
    describe("'extends' field value completions", () => {
        it("suggests other environments that do not create an inheritance loop", () => {
            const collection = createCollectionWithEnvironments(
                [
                    { name: "Base" },
                    { name: "Staging", extends: "Base" },
                    { name: "Dev" },
                ],
                CollectionFormat.Bru,
            );

            const completions = getExtendsValueCompletions(
                "/collection/environments/Dev.bru",
                collection,
            );

            expect(completions?.map(({ label }) => label).sort()).toEqual([
                "Base",
                "Staging",
            ]);
        });

        it("does not suggest the environment itself", () => {
            const collection = createCollectionWithEnvironments(
                [{ name: "Base" }, { name: "Dev" }],
                CollectionFormat.Bru,
            );

            const completions = getExtendsValueCompletions(
                "/collection/environments/Dev.bru",
                collection,
            );

            expect(completions?.map(({ label }) => label)).not.toContain("Dev");
        });

        it("does not suggest an environment that would directly create an inheritance loop", () => {
            const collection = createCollectionWithEnvironments(
                [
                    { name: "Base" },
                    { name: "Loop", extends: "Dev" },
                    { name: "Dev" },
                ],
                CollectionFormat.Bru,
            );

            const completions = getExtendsValueCompletions(
                "/collection/environments/Dev.bru",
                collection,
            );

            expect(completions?.map(({ label }) => label).sort()).toEqual([
                "Base",
            ]);
        });

        it("does not suggest an environment that would indirectly create an inheritance loop", () => {
            const collection = createCollectionWithEnvironments(
                [
                    { name: "Base" },
                    { name: "Loop", extends: "Intermediate" },
                    { name: "Intermediate", extends: "Dev" },
                    { name: "Dev" },
                ],
                CollectionFormat.Bru,
            );

            const completions = getExtendsValueCompletions(
                "/collection/environments/Dev.bru",
                collection,
            );

            expect(completions?.map(({ label }) => label).sort()).toEqual([
                "Base",
            ]);
        });

        it("returns a text edit that replaces everything after the colon", () => {
            const collection = createCollectionWithEnvironments(
                [{ name: "Base" }, { name: "Dev" }],
                CollectionFormat.Bru,
            );

            const completions = getExtendsValueCompletions(
                "/collection/environments/Dev.bru",
                collection,
            );

            expect(completions).toHaveLength(1);
            expect(completions?.[0].textEdit).toEqual({
                newText: " Base",
                range: {
                    start: { line: 0, character: 8 },
                    end: { line: 0, character: 9 },
                },
            });
        });

        it("returns undefined when the position is not within the 'extends' field value", () => {
            const documentText = "vars {\n}";
            const documentHelper = new TextDocumentHelper(documentText);
            const { textOutsideOfBlocks } = parseBruFile(
                documentHelper,
                BrunoFileType.EnvironmentFile,
            );

            const result = getCompletionsForPositionOutsideOfBlocks(
                {
                    filePath: "/collection/environments/Dev.bru",
                    documentHelper,
                    position: new Position(0, 0),
                    token: CancellationToken.None,
                },
                BrunoFileType.EnvironmentFile,
                [],
                createCollectionWithEnvironments(
                    [{ name: "Base" }, { name: "Dev" }],
                    CollectionFormat.Bru,
                ),
                textOutsideOfBlocks,
            );

            expect(
                result?.some(({ label }) => ["Base", "Dev"].includes(label)),
            ).toBe(false);
        });
    });

    it("suggests the 'extends' key itself when the document does not have one yet", () => {
        const collection = createCollectionWithEnvironments(
            [{ name: "Dev" }],
            CollectionFormat.Bru,
        );

        const result = getCompletionsForPositionOutsideOfBlocks(
            createBaseRequest(
                "/collection/environments/Dev.bru",
                "",
                new Position(0, 0),
            ),
            BrunoFileType.EnvironmentFile,
            [],
            collection,
            [],
        );

        expect(
            result?.some(
                ({ label }) => label == EnvironmentFileTopLevelField.Extends,
            ),
        ).toBe(true);
    });

    it("lets the user choose from the available environments when suggesting the 'extends' key", () => {
        const collection = createCollectionWithEnvironments(
            [{ name: "Dev" }, { name: "Staging" }, { name: "Prod" }],
            CollectionFormat.Bru,
        );

        const result = getCompletionsForPositionOutsideOfBlocks(
            createBaseRequest(
                "/collection/environments/Dev.bru",
                "",
                new Position(0, 0),
            ),
            BrunoFileType.EnvironmentFile,
            [],
            collection,
            [],
        );

        const extendsCompletion = result?.find(
            ({ label }) => label == EnvironmentFileTopLevelField.Extends,
        );

        expect(
            (extendsCompletion?.textEdit as TextEdit | undefined)?.newText,
        ).toBe(`${EnvironmentFileTopLevelField.Extends}: \${1|Staging,Prod|}`);
    });

    it("suggests the top-level 'extends' key when 'extends' appears inside a block", () => {
        const documentText = "vars {\n    extends: something\n}\n";
        const documentHelper = new TextDocumentHelper(documentText);
        const { textOutsideOfBlocks } = parseBruFile(
            documentHelper,
            BrunoFileType.EnvironmentFile,
        );

        const collection = createCollectionWithEnvironments(
            [{ name: "Dev" }, { name: "Base" }],
            CollectionFormat.Bru,
        );

        const result = getCompletionsForPositionOutsideOfBlocks(
            {
                filePath: "/collection/environments/Dev.bru",
                documentHelper,
                position: new Position(3, 0),
                token: CancellationToken.None,
            },
            BrunoFileType.EnvironmentFile,
            [],
            collection,
            textOutsideOfBlocks,
        );

        expect(
            result?.some(
                ({ label }) => label == EnvironmentFileTopLevelField.Extends,
            ),
        ).toBe(true);
    });
});

function getExtendsValueCompletions(
    filePath: string,
    collection: TypedCollection,
) {
    const documentText = "extends: ";
    const documentHelper = new TextDocumentHelper(documentText);
    const { textOutsideOfBlocks } = parseBruFile(
        documentHelper,
        BrunoFileType.EnvironmentFile,
    );

    return getCompletionsForPositionOutsideOfBlocks(
        {
            filePath,
            documentHelper,
            position: new Position(0, 9),
            token: CancellationToken.None,
        },
        BrunoFileType.EnvironmentFile,
        [],
        collection,
        textOutsideOfBlocks,
    );
}

function createBaseRequest(
    filePath: string,
    documentText: string,
    position: Position,
): LanguageFeatureBaseRequest {
    return {
        filePath,
        documentHelper: new TextDocumentHelper(documentText),
        position,
        token: CancellationToken.None,
    };
}
