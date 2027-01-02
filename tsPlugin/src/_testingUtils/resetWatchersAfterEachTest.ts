import { afterEach } from "@jest/globals";
// Must not import the plugin (e.g. via `.`). Otherwise, it is loaded before the tests can mock its modules with `jest.mock`.
import { resetWatchers } from "./watchers";

// The callbacks of the recorded watchers reference the language services of the tests.
// Without removing them, all language services of a test file stay in memory, which can exceed the heap limit of the worker.
afterEach(resetWatchers);
