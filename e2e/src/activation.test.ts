import * as assert from "node:assert";
import { getExtensionApi } from "./utils";

// Registered outside of any suite, so that it is a root hook. It runs before the tests of all files, regardless of
// the order in which the files are loaded. Afterwards, the check would be pointless, since other tests activate the
// extension themselves, e.g. by focusing its view or opening a Bru file. If it fails, all tests are skipped.
suiteSetup("activates for a workspace with Bruno collections", async () => {
    // Nothing has been done in VS Code before, so only the activation events of the `package.json` can activate the extension.
    assert.ok(
        await getExtensionApi(),
        "The extension did not return the test API.",
    );
});
