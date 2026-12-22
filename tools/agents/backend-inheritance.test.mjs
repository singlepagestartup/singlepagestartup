import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { tmpdir } from "node:os";
import { test } from "node:test";
import { checkBackendInheritance } from "./backend-inheritance.mjs";

function withEntity(run, changes = {}, entity = "crm/models/step") {
  const root = mkdtempSync(join(tmpdir(), "sps-backend-inheritance-"));
  const lib = `libs/modules/${entity}/backend/app/api/src/lib`;
  const files = {
    "bootstrap.ts":
      'import { Controller } from "./controller";\nimport { Service } from "./service";',
    "controller/index.ts": 'export { Controller } from "./startup";',
    "controller/singlepage/index.ts": "export class Controller {}",
    "controller/startup/index.ts":
      'import { Controller as ParentController } from "../singlepage";\nexport class Controller extends ParentController {}',
    "service/index.ts": 'export { Service } from "./startup";',
    "service/singlepage/index.ts": "export class Service {}",
    "service/startup/index.ts":
      'import { Service as ParentService } from "../singlepage";\nexport class Service extends ParentService {}',
    ...changes,
  };
  try {
    for (const [file, contents] of Object.entries(files)) {
      if (contents === undefined) continue;
      const path = join(root, lib, file);
      mkdirSync(dirname(path), { recursive: true });
      writeFileSync(path, contents);
    }
    run(checkBackendInheritance(root), lib);
  } finally {
    rmSync(root, { force: true, recursive: true });
  }
}

test("accepts both public Startup classes reached by the entity bootstrap", () => {
  withEntity((result) => {
    assert.equal(result.checked, 1);
    assert.deepEqual(result.violations, []);
    assert.deepEqual(result.exceptions, []);
  });
});

test("accepts auxiliary exports beside either explicit or wildcard Startup exports", () => {
  for (const publicIndex of [
    'export { Service } from "./startup";\nexport * from "./types";',
    'export * from "./startup";\nexport * from "./types";',
    'export { Service } from "./startup";\nexport * from "./singlepage";',
  ]) {
    withEntity((result) => assert.deepEqual(result.violations, []), {
      "service/index.ts": publicIndex,
      "service/types.ts":
        "export interface Props {}\nexport const helper = true;",
    });
  }
});

test("rejects competing wildcard exports of the base and effective classes", () => {
  withEntity(
    (result, lib) =>
      assert(
        result.violations.some(
          ({ file, message }) =>
            file === lib + "/controller/index.ts" &&
            /Export Controller/.test(message),
        ),
      ),
    {
      "controller/index.ts":
        'export * from "./singlepage";\nexport * from "./startup";',
    },
  );
});

test("accepts erased inline type imports and reexports through the public entrypoint", () => {
  withEntity((result) => assert.deepEqual(result.violations, []), {
    "controller/index.ts":
      'export { Controller } from "./startup";\nexport interface Props {}',
    "controller/singlepage/index.ts":
      'import { type Props } from "..";\nexport { type Props } from "..";\nexport class Controller {}',
    "controller/startup/index.ts":
      'import { type Props } from "..";\nimport { Controller as ParentController } from "../singlepage";\nexport class Controller extends ParentController {}',
  });
});

test("rejects runtime reexports and mixed, side-effect, default or namespace imports through the public entrypoint", () => {
  for (const dependency of [
    'import { type Props, Controller as CurrentController } from "..";',
    'import "..";',
    'import CurrentController from "..";',
    'import * as CurrentController from "..";',
    'export { type Props, Controller as CurrentController } from "..";',
    'export * from "..";',
  ]) {
    withEntity(
      (result, lib) =>
        assert(
          result.violations.some(
            ({ file, message }) =>
              file === lib + "/controller/singlepage/index.ts" &&
              /Cycle/.test(message),
          ),
        ),
      {
        "controller/singlepage/index.ts":
          dependency + "\nexport class Controller {}",
      },
    );
  }
});

test("accepts a Singlepage class exported under its public name through a local alias or barrel", () => {
  for (const base of [
    "class Base {}\nexport { Base as Controller };",
    'export { Base as Controller } from "./base";',
    'export * from "./base";',
  ]) {
    withEntity((result) => assert.deepEqual(result.violations, []), {
      "controller/singlepage/index.ts": base,
      "controller/singlepage/base.ts":
        "export class Base {}\nexport { Base as Controller };",
    });
  }
});

test("rejects a Singlepage entrypoint that defines only a type for the required class", () => {
  withEntity(
    (result, lib) =>
      assert(
        result.violations.some(
          ({ file, message }) =>
            file === lib + "/service/singlepage/index.ts" &&
            /Export the Singlepage Service class/.test(message),
        ),
      ),
    { "service/singlepage/index.ts": "export interface Service {}" },
  );
});

test("reports the entity and file when a Startup layer is missing", () => {
  withEntity(
    (result, lib) => {
      assert(
        result.violations.some(
          ({ file, message }) =>
            file === lib + "/controller/startup/index.ts" &&
            /Missing/.test(message),
        ),
      );
    },
    { "controller/startup/index.ts": undefined },
  );
});

test("rejects a root export of the Singlepage rather than the effective class", () => {
  withEntity(
    (result, lib) => {
      assert(
        result.violations.some(
          ({ file, message }) =>
            file === lib + "/service/index.ts" &&
            /Export Service/.test(message),
        ),
      );
    },
    { "service/index.ts": 'export { Service } from "./singlepage";' },
  );
});

test("rejects a bootstrap that bypasses the public entrypoint", () => {
  withEntity(
    (result, lib) => {
      assert(
        result.violations.some(
          ({ file, message }) =>
            file === lib + "/bootstrap.ts" &&
            /directly from a layer/.test(message),
        ),
      );
    },
    {
      "bootstrap.ts":
        'import { Controller } from "./controller/startup";\nimport { Service } from "./service";',
    },
  );
});

test("rejects a Startup class that creates a cycle through its own public entrypoint", () => {
  withEntity(
    (result, lib) => {
      assert(
        result.violations.some(
          ({ file, message }) =>
            file === lib + "/controller/startup/index.ts" &&
            /Cycle/.test(message),
        ),
      );
    },
    {
      "controller/startup/index.ts":
        'import { Controller as ParentController } from "..";\nexport class Controller extends ParentController {}',
    },
  );
});

test("reports the deferred Blog Article Controller without allowing other flat classes", () => {
  const flatController = {
    "controller/index.ts": "export class Controller {}",
    "controller/singlepage/index.ts": undefined,
    "controller/startup/index.ts": undefined,
  };
  withEntity(
    (result, lib) => {
      assert.deepEqual(result.violations, []);
      assert.deepEqual(result.exceptions, [
        { file: lib + "/controller/index.ts", issue: 364 },
      ]);
    },
    flatController,
    "blog/models/article",
  );
  withEntity(
    (result) => {
      assert(result.violations.length > 0);
      assert.deepEqual(result.exceptions, []);
    },
    flatController,
    "blog/models/category",
  );
});
