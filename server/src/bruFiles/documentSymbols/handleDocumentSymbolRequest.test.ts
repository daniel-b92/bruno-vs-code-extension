import {
    BrunoCollectionSettingsFile,
    BrunoFolderSettingsFile,
    BrunoRequestFile,
    CollectionFormat,
    TextDocumentHelper,
} from "@global_shared";
import { createCollectionWithItems } from "@global_shared/_testingUtils";
import { Position, Range, SymbolKind } from "vscode-languageserver";
import { handleDocumentSymbolRequest } from "./handleDocumentSymbolRequest";

describe("Bru document symbols", () => {
    const requestPath = "/collection/task.bru";
    const folderPath = "/collection/tasks/folder.bru";
    const settingsPath = "/collection/collection.bru";
    const environmentPath = "/collection/environments/dev.bru";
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
                kind: SymbolKind.Namespace,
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
                kind: SymbolKind.Namespace,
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
                kind: SymbolKind.Namespace,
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
                "/collection/unknown.bru",
                collection,
            ),
        ).toEqual([]);
    });
});
