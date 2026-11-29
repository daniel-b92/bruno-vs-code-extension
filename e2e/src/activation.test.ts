import * as assert from "node:assert";
import { getExtensionApi } from "./utils";

suite("Activation", () => {
    test("activates for a workspace with Bruno collections", async () => {
        // No file is opened before, so only the activation events of the `package.json` can activate the extension.
        assert.ok(
            await getExtensionApi(),
            "The extension did not return the test API.",
        );
    });
});
