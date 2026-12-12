import { describe, expect, it } from "@jest/globals";
import { join } from "path";
import {
    BrunoRequestFile,
    CollectionDirectory,
    CollectionFormat,
} from "@global_shared";
import {
    createBrunoWorkspace,
    createEnvironmentFile,
    getHoverText,
    absolutePath,
} from "@global_shared/_testingUtils";
import {
    CURSOR,
    requestCompletions,
    requestHover,
    RequestOptions,
    TestFile,
    toTestFile,
} from "../_testingUtils/languageRequestTestUtils";

// Variables are only supported in the environment files of `bru` collections.
describe("variables in {{...}} of environment files", () => {
    describe("hovers", () => {
        it.each([
            ["another environment is configured", "dev"],
            ["no environment is configured", undefined],
            ["the configured environment does not exist", "renamed"],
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

        it("shows that Bruno uses the variable of the own environment if only environments define it and another one is configured", () => {
            const text = hover(
                environment("prod", ["name"], { read: READ_WITH_CURSOR }),
                [environment("dev", ["name"])],
                "dev",
            );

            expect(text).toContain(
                "_Bruno uses the definition of the environment `prod`._",
            );
        });

        it("does not mention the used environment if only environments define the variable and the own one is configured", () => {
            const text = hover(
                environment("prod", ["name"], { read: READ_WITH_CURSOR }),
                [environment("dev", ["name"])],
                "prod",
            );

            expect(text).toContain("| `prod` | &#x2611; |");
            expect(text).not.toContain("_Bruno uses");
        });

        it.each([
            ["another environment is configured", "dev"],
            ["no environment is configured", undefined],
        ])(
            "does not mention the used environment if it contains the only definition and %s",
            (_, configuredEnvironmentName) => {
                const text = hover(
                    environment("prod", ["name"], { read: READ_WITH_CURSOR }),
                    [environment("dev", ["other"])],
                    configuredEnvironmentName,
                );

                expect(text).toContain("| `prod` | - |");
                expect(text).not.toContain("_Bruno uses");
                expect(text).not.toContain(NOTE_FOR_MISSING_DEFINITION);
            },
        );

        it.each([
            ["another environment is configured", "dev", []],
            ["no environment is configured", undefined, []],
            [
                "a collection variable is used instead",
                "dev",
                [collection(["name"])],
            ],
        ])(
            "mentions that the own environment does not have the variable if only others define it and %s",
            (_, configuredEnvironmentName, otherFiles) => {
                const text = hover(
                    environment("prod", [], { read: READ_WITH_CURSOR }),
                    [environment("dev", ["name"]), ...otherFiles],
                    configuredEnvironmentName,
                );

                expect(text).toContain(NOTE_FOR_MISSING_DEFINITION);
            },
        );

        it("mentions that the own environment does not have the variable if a global environment variable is used instead", () => {
            const brunoWorkspace = createBrunoWorkspace({
                globalEnvironments: [
                    { name: "global", variables: [{ key: "name" }] },
                ],
            });

            const text = hover(
                environment("prod", [], { read: READ_WITH_CURSOR }),
                [environment("dev", ["name"])],
                "dev",
                brunoWorkspace,
            );

            expect(text).toContain(NOTE_FOR_MISSING_DEFINITION);
            expect(text).toContain(
                "**Global environment variable definitions:**",
            );
        });

        it("does not mention a missing definition if the own environment is configured", () => {
            const text = hover(
                environment("prod", [], { read: READ_WITH_CURSOR }),
                [environment("dev", ["name"])],
                "prod",
            );

            expect(text).toContain("| `dev` | - |");
            expect(text).not.toContain(NOTE_FOR_MISSING_DEFINITION);
        });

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

        it.each([
            [
                "a folder variable",
                () => folder(["name"]),
                `the folder variable in \`${join("..", "folder", "folder.bru")}\``,
            ],
            [
                "a request variable",
                () => request(["name"]),
                `the request variable in \`${join("..", "folder", "request.bru")}\``,
            ],
        ])(
            "mentions that %s can override the variable of the environment",
            (_, getDefinition, expected) => {
                const text = hover(
                    environment("prod", ["name"], { read: READ_WITH_CURSOR }),
                    [collection(["name"]), getDefinition()],
                    "prod",
                );

                expect(text).toContain(
                    "_Bruno uses the definition of the environment `prod`._",
                );
                expect(text).toContain(
                    `_May be overridden for individual requests, e.g. by ${expected}._`,
                );
            },
        );

        describe("with environments that inherit from the own one", () => {
            const noteForInheritingEnvironments =
                "_May be overridden by environments that inherit from this one";

            it.each([
                ["no environment is configured", undefined],
                ["an unrelated environment is configured", "unrelated"],
            ])(
                "mentions that they can override the variable of the own environment if %s",
                (_, configuredEnvironmentName) => {
                    const text = hover(
                        environment("base", ["name"], {
                            read: READ_WITH_CURSOR,
                        }),
                        [
                            collection(["name"]),
                            environment("unrelated", ["name"]),
                            environment("dev", ["name"], {
                                extendsEnvironment: "base",
                            }),
                        ],
                        configuredEnvironmentName,
                    );

                    expect(text).toContain(
                        "_Bruno uses the definition of the environment `base`._",
                    );
                    expect(text).toContain(
                        `${noteForInheritingEnvironments}, e.g. by \`dev\`._`,
                    );
                },
            );

            it("mentions that an indirectly inheriting environment can override a collection variable", () => {
                const text = hover(
                    environment("base", [], { read: READ_WITH_CURSOR }),
                    [
                        collection(["name"]),
                        environment("staging", [], {
                            extendsEnvironment: "base",
                        }),
                        environment("dev", ["name"], {
                            extendsEnvironment: "staging",
                        }),
                    ],
                    undefined,
                );

                expect(text).toContain("| &#x2611; |");
                expect(text).toContain(
                    `${noteForInheritingEnvironments}, e.g. by \`dev\`._`,
                );
            });

            it.each([
                ["the own environment", "base"],
                ["an inheriting environment", "dev"],
            ])(
                "adds no note if %s is configured",
                (_, configuredEnvironmentName) => {
                    const text = hover(
                        environment("base", ["name"], {
                            read: READ_WITH_CURSOR,
                        }),
                        [
                            collection(["name"]),
                            environment("dev", ["name"], {
                                extendsEnvironment: "base",
                            }),
                        ],
                        configuredEnvironmentName,
                    );

                    expect(text).toContain(
                        `_Bruno uses the definition of the environment \`${configuredEnvironmentName}\`._`,
                    );
                    expect(text).not.toContain(noteForInheritingEnvironments);
                },
            );

            it("adds no note if they only define other variables", () => {
                const text = hover(
                    environment("base", ["name"], { read: READ_WITH_CURSOR }),
                    [
                        collection(["name"]),
                        environment("unrelated", ["name"]),
                        environment("dev", ["other"], {
                            extendsEnvironment: "base",
                        }),
                    ],
                    undefined,
                );

                expect(text).not.toContain(noteForInheritingEnvironments);
            });

            it("adds no note for environments that the own one inherits from as well", () => {
                const text = hover(
                    environment("base", ["name"], {
                        read: READ_WITH_CURSOR,
                        extendsEnvironment: "dev",
                    }),
                    [
                        collection(["name"]),
                        environment("dev", ["name"], {
                            extendsEnvironment: "base",
                        }),
                    ],
                    undefined,
                );

                expect(text).not.toContain(noteForInheritingEnvironments);
            });
        });

        it("adds no note about overrides if folders and requests only define other variables", () => {
            const text = hover(
                environment("prod", ["name"], { read: READ_WITH_CURSOR }),
                [collection(["name"]), folder(["other"]), request(["other"])],
                "prod",
            );

            expect(text).not.toContain("_May be overridden");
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
                [
                    "inDev",
                    `collection variable · ${join("..", "collection.bru")}`,
                ],
                ["inProd", "Env 'prod'"],
            ]);
        });

        it("does not offer a variable in its own value, even if it is defined elsewhere", async () => {
            const result = await requestCompletions(
                CollectionFormat.Bru,
                // The value is the one of the variable `url`.
                environment("prod", ["other"], { read: `{{${CURSOR}` }),
                [collection(["url"]), environment("dev", ["url"])],
            );
            const labels = result?.map(({ label }) => label);

            expect(labels).toContain("other");
            expect(labels).not.toContain("url");
        });
    });
});

const READ_WITH_CURSOR = `{{na${CURSOR}me}}`;
const NOTE_FOR_MISSING_DEFINITION =
    "_The environment `prod` neither defines nor inherits this variable._";

function hover(
    source: TestFile,
    otherFiles: TestFile[],
    configuredEnvironmentName: string | undefined,
    brunoWorkspace?: RequestOptions["brunoWorkspace"],
) {
    return getHoverText(
        requestHover(CollectionFormat.Bru, source, otherFiles, {
            configuredEnvironmentName,
            brunoWorkspace,
        }),
    );
}

function collection(variables: string[]): TestFile {
    return {
        item: new CollectionDirectory(
            absolutePath("collection"),
            absolutePath("collection/collection.bru"),
        ),
        content: `vars:pre-request {\n${toFields(variables)}}\n`,
    };
}

function folder(variables: string[]): TestFile {
    return {
        item: new CollectionDirectory(
            absolutePath("collection/folder"),
            absolutePath("collection/folder/folder.bru"),
        ),
        content: `vars:pre-request {\n${toFields(variables)}}\n`,
    };
}

function request(variables: string[]) {
    return toTestFile({
        item: new BrunoRequestFile(
            absolutePath("collection/folder/request.bru"),
        ),
        content: `vars:pre-request {\n${toFields(variables)}}\n`,
    });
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
    return toTestFile({
        item: createEnvironmentFile(
            {
                name,
                extends: extendsEnvironment,
                variables: variables.map((key) => ({ key })),
            },
            CollectionFormat.Bru,
        ),
        content: `vars {\n${toFields(variables)}  url: ${read}\n}\n`,
    });
}

function toFields(variables: string[]) {
    return variables.map((name) => `  ${name}: value\n`).join("");
}
