/**
 * BDD Suite: apps/api startup contract.
 *
 * Given: suite fixtures and test doubles are prepared for deterministic behavior.
 * When: a scenario action from this suite is executed.
 * Then: assertions verify expected observable behavior and contracts.
 */

import { readFileSync } from "node:fs";
import { resolve } from "node:path";

describe("apps/api startup contract", () => {
  it("mounts startup module route in api host", () => {
    const appSource = readFileSync(
      resolve(process.cwd(), "apps/api/app.ts"),
      "utf-8",
    );

    expect(appSource).toContain("startup: startupApp");
    expect(appSource).toContain(
      "mountApiModules(app, apiModules, contentModules)",
    );
  });

  it("only imports business applications through their public module APIs", () => {
    const source = readFileSync(
      resolve(process.cwd(), "apps/api/app.ts"),
      "utf8",
    );
    const apiImports = Array.from(
      source.matchAll(/from "(@sps\/[^"]+\/backend\/app\/api[^"]*)"/g),
      (match) => match[1],
    );
    expect(apiImports).toContain("@sps/rbac/backend/app/api");
    for (const path of apiImports)
      expect(path).toMatch(/^@sps\/[^/]+\/backend\/app\/api$/);
  });
});
