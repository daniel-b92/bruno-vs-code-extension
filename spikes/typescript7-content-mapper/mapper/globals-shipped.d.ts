// The recommended alternative of assumption 2: the types of `expect` and `test` are dependencies of the mapper package.
// All supplemental scripts reference this file, so the globals are only declared once. A `tsconfig.json` without Bruno
// files can list it in `types` (assumption 9).
/// <reference path="./bruno-runtime.d.ts" />
/// <reference types="chai" />
/// <reference types="mocha" />
declare var expect: Chai.ExpectStatic;
declare var test: Mocha.TestFunction;
