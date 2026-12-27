// Config for the mutation tests (see `stryker.config.json`). They only run the tests of the `shared` project.
// Otherwise, tests of other projects that import the mutated files would run as well, which takes much longer.
const { projects } = require("./jest.config.js");

module.exports = projects.find(({ displayName }) => displayName === "shared");
