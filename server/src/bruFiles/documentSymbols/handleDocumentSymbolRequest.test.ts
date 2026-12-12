import {
    BrunoCollectionSettingsFile,
    BrunoFolderSettingsFile,
    BrunoRequestFile,
    CollectionFormat,
    TextDocumentHelper,
} from "@global_shared";
import {
    createCollectionWithItems,
    absolutePath,
} from "@global_shared/_testingUtils";
import { Position, Range, SymbolKind } from "vscode-languageserver";
import { handleDocumentSymbolRequest } from "./handleDocumentSymbolRequest";

describe("Bru document symbols", () => {
    const requestPath = absolutePath("collection/task.bru");
    const folderPath = absolutePath("collection/tasks/folder.bru");
    const settingsPath = absolutePath("collection/collection.bru");
    const environmentPath = absolutePath("collection/environments/dev.bru");
    const { collection } = createCollectionWithItems(
        [
            new BrunoRequestFile(requestPath),
            new BrunoFolderSettingsFile(folderPath),
            new BrunoCollectionSettingsFile(settingsPath),
        ],
        CollectionFormat.Bru,
        ["dev"],
    );

    it("returns full block ranges in source order and selects only the names", () => {
        const doc = new TextDocumentHelper(
            "meta {\r\n  name: Task\r\n}\r\n\r\n" +
                "script:pre-request {\r\n  const ready = true;\r\n}\r\n" +
                "headers {\r\n}\r\n",
        );
        expect(
            handleDocumentSymbolRequest(doc, requestPath, collection),
        ).toEqual([
            {
                name: "meta",
                children: [
                    {
                        name: "name",
                        kind: SymbolKind.Key,
                        range: Range.create(1, 2, 1, 12),
                        selectionRange: Range.create(1, 2, 1, 6),
                    },
                ],
                kind: SymbolKind.Object,
                range: Range.create(
                    Position.create(0, 0),
                    Position.create(2, 1),
                ),
                selectionRange: Range.create(
                    Position.create(0, 0),
                    Position.create(0, 4),
                ),
            },
            {
                name: "script:pre-request",
                kind: SymbolKind.Function,
                range: Range.create(
                    Position.create(4, 0),
                    Position.create(6, 1),
                ),
                selectionRange: Range.create(
                    Position.create(4, 0),
                    Position.create(4, 18),
                ),
            },
            {
                name: "headers",
                kind: SymbolKind.Object,
                range: Range.create(
                    Position.create(7, 0),
                    Position.create(8, 1),
                ),
                selectionRange: Range.create(
                    Position.create(7, 0),
                    Position.create(7, 7),
                ),
            },
        ]);
    });

    it.each([
        [folderPath, "meta {\n  name: Tasks\n}\n", "meta"],
        [settingsPath, "headers {\n  accept: application/json\n}\n", "headers"],
        [environmentPath, "vars:secret [\n  token\n]\n", "vars:secret"],
    ])("provides symbols for %s", (path, content, name) => {
        expect(
            handleDocumentSymbolRequest(
                new TextDocumentHelper(content),
                path,
                collection,
            ),
        ).toMatchObject([{ name, range: Range.create(0, 0, 2, 1) }]);
    });

    it.each([
        [requestPath, "meta {\n  name: Task\n}\n", SymbolKind.Object],
        [environmentPath, "vars:secret [\n  token\n]\n", SymbolKind.Array],
        [
            requestPath,
            "script:pre-request {\n  const ready = true;\n}\n",
            SymbolKind.Function,
        ],
        [requestPath, "body:json {\n  {}\n}\n", SymbolKind.String],
        [requestPath, "body:text {\n  hello\n}\n", SymbolKind.String],
    ])("maps the block type to a symbol kind for %s", (path, content, kind) => {
        expect(
            handleDocumentSymbolRequest(
                new TextDocumentHelper(content),
                path,
                collection,
            ),
        ).toMatchObject([{ kind }]);
    });

    it.each([
        [
            requestPath,
            "params:query {\n  second: blue\n  first: green\n}\n",
            ["second", "first"],
        ],
        [folderPath, "meta {\n  name: Tasks\n}\n", ["name"]],
        [
            settingsPath,
            "headers {\n  accept: application/json\n}\n",
            ["accept"],
        ],
        [
            environmentPath,
            "vars:secret [\n  ALPHA,\n  BETA\n]\n",
            ["ALPHA", "BETA"],
        ],
    ])(
        "provides child symbols in source order for %s",
        (path, content, names) => {
            const [symbol] = handleDocumentSymbolRequest(
                new TextDocumentHelper(content),
                path,
                collection,
            );

            expect(symbol.children?.map(({ name }) => name)).toEqual(names);
        },
    );

    it.each([
        [
            "vars:pre-request {\n  msg: '''\n    hello\n  '''\n}\n",
            "msg",
            Range.create(1, 2, 3, 5),
        ],
        [
            "meta {\n  tags: [\n    urgent,\n  ]\n}\n",
            "tags",
            Range.create(1, 2, 3, 3),
        ],
        [
            "meta {\n  tags: [\n    urgent,\n  \n}\n",
            "tags",
            Range.create(1, 2, 2, 11),
        ],
        ["meta {\n  tags: [\n  \n}\n", "tags", Range.create(1, 2, 1, 9)],
    ])(
        "covers the full field in %j and only selects the key",
        (content, key, range) => {
            const [block] = handleDocumentSymbolRequest(
                new TextDocumentHelper(content),
                requestPath,
                collection,
            );
            expect(block.children).toEqual([
                {
                    name: key,
                    kind: SymbolKind.Key,
                    range,
                    selectionRange: Range.create(1, 2, 1, 2 + key.length),
                },
            ]);
        },
    );

    it("skips blank keys but retains the block and valid keys", () => {
        const [block] = handleDocumentSymbolRequest(
            new TextDocumentHelper(
                "meta {\n  ~: value\n  : value\n  name: Task\n}\n",
            ),
            requestPath,
            collection,
        );
        expect(block.name).toBe("meta");
        expect(block.children?.map(({ name }) => name)).toEqual(["name"]);
    });

    it.each([
        [requestPath, "meta {\n  ~key: value\n}\n", ["key"]],
        [environmentPath, "vars:secret [\n  ~B,\n  C\n]\n", ["B", "C"]],
    ])("retains disabled entries in %s", (path, content, names) => {
        const [block] = handleDocumentSymbolRequest(
            new TextDocumentHelper(content),
            path,
            collection,
        );
        expect(block.children?.map(({ name }) => name)).toEqual(names);
    });

    it("retains prior symbols when the last block is incomplete", () => {
        const doc = new TextDocumentHelper("meta {\n}\n\nheaders {\n");
        expect(
            handleDocumentSymbolRequest(doc, requestPath, collection),
        ).toMatchObject([{ name: "meta" }]);
    });

    it("returns no symbols for unregistered files", () => {
        const doc = new TextDocumentHelper("meta {\n}\n");
        expect(
            handleDocumentSymbolRequest(
                doc,
                absolutePath("collection/unknown.bru"),
                collection,
            ),
        ).toEqual([]);
    });
});
