import { describe, it, expect } from "@jest/globals";
import {
    BrunoEnvironmentFile,
    BrunoFileType,
    CollectionFormat,
    EnvironmentFileTopLevelField,
    parseBruFile,
    Position,
    TextDocumentHelper,
} from "@global_shared";
import { createCollectionWithEnvironments } from "@global_shared/_testingUtils";
import { CancellationToken, TextEdit } from "vscode-languageserver";
import { getCompletionsForPositionOutsideOfBlocks } from "./getCompletionsForPositionOutsideOfBlocks";
import { LanguageFeatureBaseRequest, TypedCollection } from "../../shared";
import {
    CURSOR,
    requestCompletions,
    toTestFile,
} from "../../shared/_testingUtils/languageRequestTestUtils";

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
            const collection = createCollectionWithEnvironments(
                [{ name: "Base" }, { name: "Dev" }],
                CollectionFormat.Bru,
            );

            const result = getCompletionsForPositionOutsideOfBlocks(
                createBaseRequest(
                    "/collection/environments/Dev.bru",
                    "vars {\n}",
                    new Position(0, 0),
                ),
                BrunoFileType.EnvironmentFile,
                [],
                [],
                collection,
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
            [],
            collection,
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
            [],
            collection,
        );

        const extendsCompletion = result?.find(
            ({ label }) => label == EnvironmentFileTopLevelField.Extends,
        );

        expect(
            (extendsCompletion?.textEdit as TextEdit | undefined)?.newText,
        ).toBe(`${EnvironmentFileTopLevelField.Extends}: \${1|Staging,Prod|}`);
    });
});

it("suggests the 'extends' key when a variable inside a block is named 'extends'", () => {
    const collection = createCollectionWithEnvironments(
        [{ name: "Dev" }],
        CollectionFormat.Bru,
    );
    const content = "vars {\n  extends: x\n}\n";
    const request = createBaseRequest(
        "/collection/environments/Dev.bru",
        content,
        new Position(3, 0),
    );
    const { blocks, textOutsideOfBlocks } = parseBruFile(
        request.documentHelper,
        BrunoFileType.EnvironmentFile,
    );

    const result = getCompletionsForPositionOutsideOfBlocks(
        request,
        BrunoFileType.EnvironmentFile,
        blocks,
        textOutsideOfBlocks,
        collection,
    );

    expect(
        result?.some(
            ({ label }) => label == EnvironmentFileTopLevelField.Extends,
        ),
    ).toBe(true);
});

it("does not suggest 'extends' when the document already has one outside the blocks, before or after them", () => {
    const collection = createCollectionWithEnvironments(
        [{ name: "Dev" }],
        CollectionFormat.Bru,
    );
    for (const content of [
        "extends: Base\n\nvars {\n  extends: x\n}\n",
        "vars {\n  extends: x\n}\n\nextends: Base\n",
    ]) {
        const request = createBaseRequest(
            "/collection/environments/Dev.bru",
            content,
            new Position(0, 0),
        );
        const { blocks, textOutsideOfBlocks } = parseBruFile(
            request.documentHelper,
            BrunoFileType.EnvironmentFile,
        );

        const result = getCompletionsForPositionOutsideOfBlocks(
            request,
            BrunoFileType.EnvironmentFile,
            blocks,
            textOutsideOfBlocks,
            collection,
        );

        expect(
            result?.some(
                ({ label }) => label == EnvironmentFileTopLevelField.Extends,
            ),
        ).toBe(false);
    }
});

it("suggests the 'extends' key through the completion request when a block variable is named 'extends'", async () => {
    const result = await requestCompletions(
        CollectionFormat.Bru,
        toTestFile({
            item: new BrunoEnvironmentFile(
                "/collection/environments/dev.bru",
                [],
            ),
            content: `vars {\n  extends: x\n}\n${CURSOR}`,
        }),
    );

    expect(
        result?.some(
            ({ label }) => label == EnvironmentFileTopLevelField.Extends,
        ),
    ).toBe(true);
});

function getExtendsValueCompletions(
    filePath: string,
    collection: TypedCollection,
) {
    return getCompletionsForPositionOutsideOfBlocks(
        createBaseRequest(filePath, "extends: ", new Position(0, 9)),
        BrunoFileType.EnvironmentFile,
        [],
        [],
        collection,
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
