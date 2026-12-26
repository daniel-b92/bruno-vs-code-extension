// Only for assumption 9: an entry that a `tsconfig.json` without Bruno files can list in `types`, so that the globals
// exist there. It declares the same as the supplemental script of the mapper.
/// <reference path="./bruno-runtime.d.ts" />
declare var expect: typeof import("chai").expect;
declare var test: typeof import("mocha").test;
