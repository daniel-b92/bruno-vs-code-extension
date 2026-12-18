import {
    createConnection,
    TextDocuments,
    ProposedFeatures,
} from "vscode-languageserver/node";
import { TextDocument } from "vscode-languageserver-textdocument";
import { startLanguageServer } from "./languageServer";

// Create a connection for the server, using Node's IPC as a transport.
// Also include all preview / proposed LSP features.
const connection = createConnection(ProposedFeatures.all);

// Create a simple text document manager.
const documents: TextDocuments<TextDocument> = new TextDocuments(TextDocument);

startLanguageServer(connection, documents);

// Listen on the connection, after all handlers have been registered.
connection.listen();
