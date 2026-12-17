import { describe, it, expect, jest, afterEach } from "@jest/globals";
import { readdir, readFile } from "fs/promises";
import { join } from "path";
import { commands, window, workspace } from "vscode";
import {
    BrunoRequestFile,
    CollectionFormat,
    RequestFileBlockName,
    RequestType,
} from "@global_shared";
import {
    createCollectionWithItems,
    createItemProviderStub,
    requestContent,
    useTemporaryDirectories,
} from "@global_shared/_testingUtils";
import { BrunoTreeItem, TypedCollectionItemProvider } from "@shared";
import { mockVsCodeSettings } from "../../../../_testingUtils";
import { createRequestFile } from "./createRequestFile";

describe("createRequestFile", () => {
    const createTemporaryDirectory = useTemporaryDirectories();

    afterEach(() => {
        jest.restoreAllMocks();
    });

    it("creates a bru request file with meta and method block", async () => {
        const directory = await createTemporaryDirectory();

        const { syncPaths } = await runCreateRequestFile(
            directory,
            CollectionFormat.Bru,
            {
                requestName: "my_request",
                pickedLabels: [RequestType.Http, RequestFileBlockName.Post],
            },
        );

        expect(await readdir(directory)).toEqual(["my_request.bru"]);
        // The collections need to contain the file before it is opened.
        expect(syncPaths).toHaveBeenCalledWith([
            join(directory, "my_request.bru"),
        ]);

        const content = await readFile(
            join(directory, "my_request.bru"),
            "utf-8",
        );

        expect(content).toContain("name: my_request");
        expect(content).toContain("type: http");
        expect(content).toContain("seq: 1");
        expect(content).toContain("post {");
    });

    it("creates a yaml request file for an http request", async () => {
        const directory = await createTemporaryDirectory();

        await runCreateRequestFile(directory, CollectionFormat.Yaml, {
            requestName: "my_request",
            pickedLabels: [RequestType.Http, RequestFileBlockName.Post],
        });

        expect(await readdir(directory)).toEqual(["my_request.yml"]);
        expect(await readFile(join(directory, "my_request.yml"), "utf-8")).toBe(
            [
                "info:",
                "  name: my_request",
                "  type: http",
                "  seq: 1",
                "",
                "http:",
                "  method: POST",
                '  url: ""',
                "",
            ].join("\n"),
        );
    });

    it("creates a yaml request file for a gRPC request without a method", async () => {
        const directory = await createTemporaryDirectory();

        await runCreateRequestFile(directory, CollectionFormat.Yaml, {
            requestName: "grpc_request",
            pickedLabels: [RequestType.Grpc],
        });

        expect(
            await readFile(join(directory, "grpc_request.yml"), "utf-8"),
        ).toBe(
            [
                "info:",
                "  name: grpc_request",
                "  type: grpc",
                "  seq: 1",
                "",
                "grpc:",
                '  url: ""',
                "",
            ].join("\n"),
        );
    });

    it("creates a yaml request file for a websocket request with the yaml type and without a method", async () => {
        const directory = await createTemporaryDirectory();

        await runCreateRequestFile(directory, CollectionFormat.Yaml, {
            requestName: "ws_request",
            pickedLabels: [RequestType.Ws],
        });

        expect(await readFile(join(directory, "ws_request.yml"), "utf-8")).toBe(
            [
                "info:",
                "  name: ws_request",
                "  type: websocket",
                "  seq: 1",
                "",
                "websocket:",
                '  url: ""',
                "",
            ].join("\n"),
        );
    });

    it("uses a sequence after the ones of existing request files and app files", async () => {
        const directory = await createTemporaryDirectory({
            "existing_request.bru":
                "meta {\n  name: existing_request\n  type: http\n  seq: 2\n}\n",
            "app.bru": "meta {\n  name: app\n  type: app\n  seq: 4\n}\n",
        });

        await runCreateRequestFile(directory, CollectionFormat.Bru, {
            requestName: "my_request",
            pickedLabels: [RequestType.Http, RequestFileBlockName.Post],
        });

        expect(
            await readFile(join(directory, "my_request.bru"), "utf-8"),
        ).toContain("seq: 5");
    });

    describe("if names are prefixed with sequences", () => {
        const settings = {
            "bru-as-code.prefixNamesWithSequence": true,
            "bru-as-code.sequenceStep": 10,
        };

        it("prefixes the file name, but not the stored name (bru)", async () => {
            const directory = await createTemporaryDirectory({
                "00010_existing.bru":
                    "meta {\n  name: existing\n  type: http\n  seq: 10\n}\n",
            });

            await runCreateRequestFile(directory, CollectionFormat.Bru, {
                requestName: "my_request",
                pickedLabels: [RequestType.Http, RequestFileBlockName.Post],
                settings,
            });

            const content = await readFile(
                join(directory, "00020_my_request.bru"),
                "utf-8",
            );
            expect(content).toContain("name: my_request");
            expect(content).toContain("seq: 20");
        });

        it("keeps digits and an underscore at the start of the entered name", async () => {
            const directory = await createTemporaryDirectory();

            await runCreateRequestFile(directory, CollectionFormat.Bru, {
                requestName: "404_not-found",
                pickedLabels: [RequestType.Http, RequestFileBlockName.Get],
                settings,
            });

            const content = await readFile(
                join(directory, "00010_404_not-found.bru"),
                "utf-8",
            );
            expect(content).toContain("name: 404_not-found\n");
        });

        it("does not prefix the file name if the sequence cannot be used as a prefix", async () => {
            const directory = await createTemporaryDirectory({
                "existing.bru":
                    "meta {\n  name: existing\n  type: http\n  seq: 1.5\n}\n",
            });

            await runCreateRequestFile(directory, CollectionFormat.Bru, {
                requestName: "my_request",
                pickedLabels: [RequestType.Http, RequestFileBlockName.Post],
                settings,
            });

            expect((await readdir(directory)).sort()).toEqual([
                "existing.bru",
                "my_request.bru",
            ]);
        });

        it("prefixes the file name, but not the stored name (yaml)", async () => {
            const directory = await createTemporaryDirectory();

            await runCreateRequestFile(directory, CollectionFormat.Yaml, {
                requestName: "my_request",
                pickedLabels: [RequestType.Http, RequestFileBlockName.Get],
                settings,
            });

            const content = await readFile(
                join(directory, "00010_my_request.yml"),
                "utf-8",
            );
            expect(content).toContain("name: my_request");
            expect(content).toContain("seq: 10");
        });

        it("does not overwrite an existing file that has the prefixed name", async () => {
            const directory = await createTemporaryDirectory({
                "00010_my_request.bru": "existing",
            });
            const showErrorMessage = jest
                .spyOn(window, "showErrorMessage")
                .mockResolvedValue(undefined);

            await runCreateRequestFile(directory, CollectionFormat.Bru, {
                requestName: "my_request",
                pickedLabels: [RequestType.Http, RequestFileBlockName.Get],
                settings,
            });

            expect(showErrorMessage).toHaveBeenCalledTimes(1);
            expect(
                await readFile(
                    join(directory, "00010_my_request.bru"),
                    "utf-8",
                ),
            ).toBe("existing");
            expect(await readdir(directory)).toEqual(["00010_my_request.bru"]);
        });
    });

    it("uses the request URL from the presets for any request type and creates matching params blocks (bru)", async () => {
        const directory = await createTemporaryDirectory({
            "bruno.json": JSON.stringify({
                presets: {
                    requestType: "graphql",
                    requestUrl: "{{baseUrl}}/users/:id?limit=10&sort=asc",
                },
            }),
        });

        await runCreateRequestFile(directory, CollectionFormat.Bru, {
            requestName: "my_request",
            pickedLabels: [RequestType.Http, RequestFileBlockName.Get],
        });

        expect(await readFile(join(directory, "my_request.bru"), "utf-8")).toBe(
            [
                "meta {",
                "  name: my_request",
                "  type: http",
                "  seq: 1",
                "}",
                "",
                "get {",
                "  url: {{baseUrl}}/users/:id?limit=10&sort=asc",
                "  body: none",
                "  auth: none",
                "}",
                "",
                "params:query {",
                "  limit: 10",
                "  sort: asc",
                "}",
                "",
                "params:path {",
                "  id: ",
                "}",
                "",
            ].join("\n"),
        );
    });

    it("uses the request URL from the presets and creates matching params for an http request (yaml)", async () => {
        const directory = await createTemporaryDirectory({
            "opencollection.yml": [
                "extensions:",
                "  bruno:",
                "    presets:",
                "      request:",
                "        type: http",
                "        url: https://example.com/users/:id?limit=10",
                "",
            ].join("\n"),
        });

        await runCreateRequestFile(directory, CollectionFormat.Yaml, {
            requestName: "my_request",
            pickedLabels: [RequestType.Http, RequestFileBlockName.Get],
        });

        expect(await readFile(join(directory, "my_request.yml"), "utf-8")).toBe(
            [
                "info:",
                "  name: my_request",
                "  type: http",
                "  seq: 1",
                "",
                "http:",
                "  method: GET",
                "  url: https://example.com/users/:id?limit=10",
                "  params:",
                "    - name: limit",
                '      value: "10"',
                "      type: query",
                "    - name: id",
                '      value: ""',
                "      type: path",
                "",
            ].join("\n"),
        );
    });

    it("does not create params for websocket requests", async () => {
        const directory = await createTemporaryDirectory({
            "bruno.json": JSON.stringify({
                presets: { requestUrl: "ws://localhost/:id?a=b" },
            }),
        });

        await runCreateRequestFile(directory, CollectionFormat.Bru, {
            requestName: "ws_request",
            pickedLabels: [RequestType.Ws],
        });

        const content = await readFile(
            join(directory, "ws_request.bru"),
            "utf-8",
        );

        expect(content).toContain("url: ws://localhost/:id?a=b");
        expect(content).not.toContain("params:");
    });

    it("preselects the request type from the presets", async () => {
        const directory = await createTemporaryDirectory({
            "bruno.json": JSON.stringify({
                presets: { requestType: "graphql" },
            }),
        });

        const { quickPick } = await runCreateRequestFile(
            directory,
            CollectionFormat.Bru,
            { requestName: "my_request", pickedLabels: [] },
        );

        expect(quickPick.activeItems).toEqual([{ label: RequestType.Graphql }]);
    });

    it("preselects no request type without presets", async () => {
        const directory = await createTemporaryDirectory();

        const { quickPick } = await runCreateRequestFile(
            directory,
            CollectionFormat.Bru,
            { requestName: "my_request", pickedLabels: [] },
        );

        expect(quickPick.activeItems).toEqual([]);
    });

    it("validates the new name against the extension of the collection format", async () => {
        const directory = await createTemporaryDirectory({
            "existing.yml": "",
            "other.bru": "",
        });

        const validateInput = await getNameValidator(
            directory,
            CollectionFormat.Yaml,
        );

        expect(await validateInput("existing")).toContain("already exists");
        expect(await validateInput("other")).toBeUndefined();
    });

    it.each(["", "  "])("rejects the empty name '%s'", async (name) => {
        const validateInput = await getNameValidator(
            await createTemporaryDirectory(),
            CollectionFormat.Bru,
        );

        expect(await validateInput(name)).toBe("The name must not be empty");
    });

    it.each([
        [true, "already exists"],
        [false, undefined],
    ])(
        "only rejects names that differ from existing ones in the prefix if names are prefixed with sequences (%s)",
        async (prefixNames, expectedError) => {
            mockVsCodeSettings({
                "bru-as-code.prefixNamesWithSequence": prefixNames,
            });
            const directory = await createTemporaryDirectory({
                "00001_login.bru": requestContent(
                    CollectionFormat.Bru,
                    "login",
                    1,
                ),
            });

            const validateInput = await getNameValidator(
                directory,
                CollectionFormat.Bru,
                createCollectionWithItems<TypedCollectionItemProvider>(
                    [
                        new BrunoRequestFile(
                            join(directory, "00001_login.bru"),
                            1,
                        ),
                    ],
                    CollectionFormat.Bru,
                    [],
                    directory,
                ).itemProvider,
            );

            expect(await validateInput("login")).toEqual(
                expectedError && expect.stringContaining(expectedError),
            );
            expect(await validateInput("logout")).toBeUndefined();
        },
    );

    it("does not create a file when no collection can be determined", async () => {
        const directory = await createTemporaryDirectory();
        const showErrorMessage = jest
            .spyOn(window, "showErrorMessage")
            .mockResolvedValue(undefined);
        const showInputBox = jest.spyOn(window, "showInputBox");

        await createRequestFile(
            {
                getAncestorCollectionForPath: () => undefined,
            } as unknown as TypedCollectionItemProvider,
            { getPath: () => directory } as BrunoTreeItem,
        );

        expect(showErrorMessage).toHaveBeenCalledTimes(1);
        expect(showInputBox).not.toHaveBeenCalled();
        expect(await readdir(directory)).toEqual([]);
    });
});

async function runCreateRequestFile(
    directory: string,
    format: CollectionFormat,
    {
        requestName,
        pickedLabels,
        settings = {},
    }: {
        requestName: string;
        pickedLabels: string[];
        /** Values of settings by their full names. */
        settings?: Record<string, unknown>;
    },
) {
    jest.spyOn(window, "showInputBox").mockResolvedValue(requestName);
    jest.spyOn(commands, "executeCommand").mockResolvedValue(undefined);
    // Use a fixed line break, so that the tests do not depend on the platform.
    jest.spyOn(workspace, "getConfiguration").mockReturnValue({
        get: (key: string) => (key in settings ? settings[key] : "\n"),
        inspect: (key: string) => ({ key, globalValue: settings[key] }),
    } as never);

    const quickPick = createFakeQuickPick();
    jest.spyOn(window, "createQuickPick").mockReturnValue(quickPick as never);

    const syncPaths = jest.fn(async (_paths: string[]) => {});
    await createRequestFile(
        Object.assign(
            createItemProviderStub<TypedCollectionItemProvider>(
                directory,
                format,
            ),
            { syncPaths },
        ),
        { getPath: () => directory } as BrunoTreeItem,
    );

    for (const label of pickedLabels) {
        await quickPick.select(label);
    }

    return { quickPick, syncPaths };
}

async function getNameValidator(
    directory: string,
    format: CollectionFormat,
    itemProvider = createItemProviderStub<TypedCollectionItemProvider>(
        directory,
        format,
    ),
) {
    const showInputBox = jest
        .spyOn(window, "showInputBox")
        .mockResolvedValue(undefined);
    jest.spyOn(window, "createQuickPick").mockReturnValue(
        createFakeQuickPick() as never,
    );

    await createRequestFile(itemProvider, {
        getPath: () => directory,
    } as BrunoTreeItem);

    const options = showInputBox.mock.calls[0][0] as unknown as {
        validateInput: (value: string) => Promise<string | undefined>;
    };

    return options.validateInput;
}

function createFakeQuickPick() {
    let selectionListener: (
        picks: { label: string }[],
    ) => Promise<void> = async () => {};

    return {
        items: [] as { label: string }[],
        activeItems: [] as { label: string }[],
        onDidChangeSelection: (
            listener: (picks: { label: string }[]) => Promise<void>,
        ) => {
            selectionListener = listener;
        },
        show: () => {},
        hide: () => {},
        dispose: () => {},
        select: (label: string) => selectionListener([{ label }]),
    };
}
