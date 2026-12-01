const fs = require("node:fs");
function failures(file) {
  const tests = JSON.parse(fs.readFileSync(file, "utf8")).testResults;
  const failures = new Map();
  for (const test of tests.filter((x) => x.status === "failed")) {
    const name = test.name.slice(test.name.indexOf("/libs/modules/") + 1);
    const cases = test.assertionResults.filter((r) => r.status === "failed");
    if (cases.length) for (const r of cases) failures.set(name + " :: " + r.fullName, true);
    else failures.set(name + " :: " + (test.message.match(/Cannot find module '[^']+'/i)?.[0] ?? test.message.split("\n").find((line) => line.trim() && !line.includes("Test suite failed"))?.trim()), true);
  }
  return failures;
}
const current = failures(process.argv[2]);
const prior = failures(process.argv[3]);
let regressions=0;
for (const name of current.keys()) {
  if (prior.has(name)) console.log("Reproduced on main:",name);
  else { regressions++; console.error("New failure:",name); }
}
if (!current.size || regressions) process.exitCode = 1;
