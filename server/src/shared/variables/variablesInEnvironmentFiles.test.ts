import { describe, expect, it } from "@jest/globals";
import {
    BrunoEnvironmentFile,
    CollectionDirectory,
    CollectionFormat,
} from "@global_shared";
import { getDummyRange, getHoverText } from "@global_shared/_testingUtils";
import {
    CURSOR,
    requestCompletions,
    requestHover,
    TestFile,
    toTestFile,
} from "../_testingUtils/languageRequestTestUtils";

// Variables are only supported in the environment files of `bru` collections.
describe("variables in {{...}} of environment files", () => {
    describe("hovers", () => {
        it.each([
            ["another environment is configured", "dev"],
            ["no environment is configured", undefined],
        ])(
            "shows that Bruno uses the variable of the own environment if %s",
            (_, configuredEnvironmentName) => {
                const text = hover(
                    environment("prod", ["name"], { read: READ_WITH_CURSOR }),
                    [collection(["name"]), environment("dev", ["name"])],
                    configuredEnvironmentName,
                );

                expect(text).toContain(
                    "_Bruno uses the definition of the environment `prod`._",
                );
            },
        );

        it("shows that Bruno uses the variable of an environment that the own one inherits from", () => {
            const text = hover(
                environment("prod", [], {
                    read: READ_WITH_CURSOR,
                    extendsEnvironment: "base",
                }),
                [
                    collection(["name"]),
                    environment("base", ["name"]),
                    environment("dev", ["name"]),
                ],
                "dev",
            );

            expect(text).toContain(
                "_Bruno uses the definition of the environment `base`._",
            );
        });

        it("shows that Bruno uses the variable of the configured environment if it inherits from the own one", () => {
            const text = hover(
                environment("base", ["name"], { read: READ_WITH_CURSOR }),
                [
                    collection(["name"]),
                    environment("dev", ["name"], {
                        extendsEnvironment: "base",
                    }),
                ],
                "dev",
            );

            expect(text).toContain(
                "_Bruno uses the definition of the environment `dev`._",
            );
        });
    });

    describe("completions", () => {
        it("only prefers the variables of the own environment to the collection variables", async () => {
            const result = await requestCompletions(
                CollectionFormat.Bru,
                environment("prod", ["inProd"], { read: `{{${CURSOR}` }),
                [
                    collection(["inProd", "inDev"]),
                    environment("dev", ["inDev"]),
                ],
                { configuredEnvironmentName: "dev" },
            );

            expect(
                result
                    ?.filter(({ label }) => ["inProd", "inDev"].includes(label))
                    .map(({ label, labelDetails }) => [
                        label,
                        labelDetails?.description,
                    ]),
            ).toEqual([
                ["inDev", "collection variable · ../collection.bru"],
                ["inProd", "Env 'prod'"],
            ]);
        });
    });
});

const READ_WITH_CURSOR = `{{na${CURSOR}me}}`;

function hover(
    source: TestFile,
    otherFiles: TestFile[],
    configuredEnvironmentName: string | undefined,
) {
    return getHoverText(
        requestHover(CollectionFormat.Bru, source, otherFiles, {
            configuredEnvironmentName,
        }),
    );
}

function collection(variables: string[]): TestFile {
    return {
        item: new CollectionDirectory(
            "/collection",
            "/collection/collection.bru",
        ),
        content: `vars:pre-request {\n${toFields(variables)}}\n`,
    };
}

function environment(
    name: string,
    variables: string[],
    {
        read = "x",
        extendsEnvironment,
    }: {
        /** The value of an additional variable in the content of the file. */
        read?: string;
        extendsEnvironment?: string;
    } = {},
) {
    const range = getDummyRange();

    return toTestFile({
        item: new BrunoEnvironmentFile(
            `/collection/environments/${name}.bru`,
            variables.map((key) => ({
                key,
                value: `from-${name}`,
                keyRange: range,
                valueRange: range,
            })),
            extendsEnvironment,
        ),
        content: `vars {\n${toFields(variables)}  url: ${read}\n}\n`,
    });
}

function toFields(variables: string[]) {
    return variables.map((name) => `  ${name}: value\n`).join("");
}
