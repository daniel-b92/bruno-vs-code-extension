import { afterEach } from "@jest/globals";
import { resetWatchers } from ".";

// The callbacks of the recorded watchers reference the language services of the tests.
// Without removing them, all language services of a test file stay in memory, which can exceed the heap limit of the worker.
afterEach(resetWatchers);
