/**
 * BDD Suite: SDK API import names.
 * Given source files import model and relation SDKs from different owners
 * When the SDK import check runs for the workspace or a selected file list
 * Then it reports each invalid local binding and the required name.
 */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import test from "node:test";
import { checkSdkImports } from "./sdk-imports.mjs";

const attributeKey = "ecommerce/models/attribute-key";
const productAttributes = "ecommerce/relations/products-to-attributes";
const currency = "billing/models/currency";
const file = "file-storage/models/file";

function fixture(t, files) {
  const root = mkdtempSync(join(tmpdir(), "sps-sdk-imports-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));

  const providers = {};
  for (const entity of [attributeKey, productAttributes, currency, file]) {
    for (const runtime of ["client", "server"]) {
      providers[`libs/modules/${entity}/sdk/${runtime}/index.ts`] =
        "export const api = {};";
    }
  }

  for (const [path, content] of Object.entries({ ...providers, ...files })) {
    const fullPath = join(root, path);
    mkdirSync(dirname(fullPath), { recursive: true });
    writeFileSync(fullPath, content);
  }

  return root;
}

test("accepts canonical names for another entity and local SDK bindings for the exact owner", (t) => {
  const files = {
    "libs/modules/ecommerce/models/product/frontend/view.tsx": `
      import { api as attributeKeyApi } from '@sps/${attributeKey}/sdk/server';
      import { api as productsToAttributesApi } from '@sps/${productAttributes}/sdk/client';
    `,
    [`libs/modules/${attributeKey}/frontend/view.tsx`]: `
      import { api } from '@sps/${attributeKey}/sdk/client';
    `,
    [`libs/modules/${productAttributes}/frontend/view.tsx`]: `
      import { api as productsToAttributesApi } from '@sps/${productAttributes}/sdk/server';
    `,
    [`libs/modules/${productAttributes}/frontend/default/index.tsx`]: `
      import { api as clientApi } from '@sps/${productAttributes}/sdk/client';
      import { api as serverApi } from '@sps/${productAttributes}/sdk/server';
    `,
    [`libs/modules/${productAttributes}/backend/service.ts`]: `
      import { api } from '@sps/${productAttributes}/sdk/server';
    `,
    [`libs/modules/${attributeKey}/frontend/default/index.tsx`]: `
      import { api as clientApi } from '@sps/${attributeKey}/sdk/client';
      import { api as serverApi } from '@sps/${attributeKey}/sdk/server';
    `,
  };
  const result = checkSdkImports(fixture(t, files), Object.keys(files));
  assert.deepEqual(result, { files: 6, violations: [] });
});

test("reports ambiguous cross-entity names at the import binding's line", (t) => {
  const file = `libs/modules/${productAttributes}/frontend/view.spec.tsx`;
  const files = {
    [file]: [
      `import {`,
      `  api as keyApi,`,
      `} from '@sps/${attributeKey}/sdk/server';`,
      `import { api as serverApi } from '@sps/${productAttributes}/sdk/server';`,
    ].join("\n"),
    [`libs/modules/${productAttributes}/frontend/other.tsx`]: `
      import { api } from '@sps/${productAttributes}/sdk/client';
    `,
    "libs/modules/ecommerce/models/product/frontend/attributes.ts": `
      import { api as productLinkApi } from '@sps/${productAttributes}/sdk/server';
    `,
    [`libs/modules/${attributeKey}/frontend/view.tsx`]: `
      import { api as serverApi } from '@sps/${attributeKey}/sdk/server';
    `,
  };
  const { violations } = checkSdkImports(fixture(t, files), Object.keys(files));

  assert.deepEqual(violations[0], {
    file,
    line: 2,
    specifier: `@sps/${attributeKey}/sdk/server`,
    actual: "keyApi",
    expected: "attributeKeyApi",
  });
  assert.deepEqual(
    violations.map(({ actual, expected }) => [actual, expected]),
    [
      ["keyApi", "attributeKeyApi"],
      ["productLinkApi", "productsToAttributesApi"],
    ],
  );
});

test("matches the entity kind as well as its module and slug", (t) => {
  const sameNamedRelation = `ecommerce/relations/attribute-key`;
  const files = {
    [`libs/modules/${sameNamedRelation}/sdk/client/index.ts`]:
      "export const api = {};",
    [`libs/modules/${attributeKey}/frontend/view.tsx`]: `
      import { api as clientApi } from '@sps/${sameNamedRelation}/sdk/client';
      import { api as serverApi } from '@sps/${attributeKey}/sdk/server';
    `,
    [`libs/modules/${sameNamedRelation}/backend/service.ts`]: `
      import { api } from '@sps/${attributeKey}/sdk/server';
    `,
    "libs/modules/ecommerce/frontend/view.tsx": `
      import { api as clientApi } from '@sps/${attributeKey}/sdk/client';
    `,
  };
  const { violations } = checkSdkImports(fixture(t, files), Object.keys(files));
  assert.deepEqual(
    violations.map(({ actual, expected }) => [actual, expected]),
    [
      ["clientApi", "attributeKeyApi"],
      ["api", "attributeKeyApi"],
      ["clientApi", "attributeKeyApi"],
    ],
  );
});

test("requires a module prefix for foreign SDKs, including in apps and JavaScript tests", (t) => {
  const files = {
    "apps/host/frontend/view.spec.jsx": `
      import { api as currencyApi } from '@sps/${currency}/sdk/server';
      import { api } from '@sps/${productAttributes}/sdk/client';
      import { api as fileStorageModuleFileApi } from '@sps/${file}/sdk/client';
    `,
    "libs/modules/ecommerce/models/product/other.ts": `
      import { api as billingModuleCurrencyApi } from '@sps/${currency}/sdk/client';
      import { api as fileApi } from '@sps/${file}/sdk/server';
    `,
    "apps/host/attributes.ts": `
      import { api as ecommerceModuleProductsToAttributesApi } from '@sps/${productAttributes}/sdk/server';
    `,
  };
  const { violations } = checkSdkImports(fixture(t, files), Object.keys(files));
  assert.deepEqual(
    violations.map(({ actual, expected }) => [actual, expected]),
    [
      ["currencyApi", "billingModuleCurrencyApi"],
      ["api", "ecommerceModuleProductsToAttributesApi"],
      ["fileApi", "fileStorageModuleFileApi"],
    ],
  );
});

test("qualifies paired client and server imports of the same endpoint by runtime", (t) => {
  const files = {
    "libs/modules/ecommerce/models/product/view.tsx": `
      import { api as productsToAttributesClientApi } from '@sps/${productAttributes}/sdk/client';
      import { api as productsToAttributesServerApi } from '@sps/${productAttributes}/sdk/server';
    `,
    "apps/host/paired.ts": `
      import { api as currencyApi } from '@sps/${currency}/sdk/client';
      import { api as currencyServerApi } from '@sps/${currency}/sdk/server';
    `,
    "apps/host/single.ts": `
      import { api as billingModuleCurrencyClientApi } from '@sps/${currency}/sdk/client';
      import { api as fileStorageModuleFileApi } from '@sps/${file}/sdk/server';
    `,
    [`libs/modules/${attributeKey}/frontend/paired.tsx`]: `
      import { api } from '@sps/${attributeKey}/sdk/client';
      import { api as attributeKeyServerApi } from '@sps/${attributeKey}/sdk/server';
    `,
  };
  const { violations } = checkSdkImports(fixture(t, files), Object.keys(files));
  assert.deepEqual(
    violations.map(({ actual, expected }) => [actual, expected]),
    [
      ["currencyApi", "billingModuleCurrencyClientApi"],
      ["currencyServerApi", "billingModuleCurrencyServerApi"],
      ["billingModuleCurrencyClientApi", "billingModuleCurrencyApi"],
    ],
  );
});

test("checks only named API imports from existing model and relation SDKs", (t) => {
  const files = {
    "apps/host/view.ts": `
      export { api as currencyApi } from '@sps/${currency}/sdk/server';
      import { api as parentApi } from '../singlepage';
      import * as currency from '@sps/${currency}/sdk/server';
      import { factory as other } from '@sps/${currency}/sdk/client';
      import { api as missing } from '@sps/ecommerce/models/nonexistent/sdk/server';
      import { api as modelApi } from '@sps/${currency}/sdk/model';
      // import { api } from '@sps/${file}/sdk/client';
      const source = "import { api } from '@sps/${file}/sdk/client';";
    `,
  };
  const { violations } = checkSdkImports(fixture(t, files), Object.keys(files));
  assert.deepEqual(violations, []);
});

test("defaults to tracked code and accepts explicit paths to new source files", (t) => {
  const tracked = "tools/tracked file.spec.mjs";
  const untracked = "tools/untracked.ts";
  const content = `import { api } from '@sps/${currency}/sdk/server';`;
  const files = {
    [tracked]: content,
    [untracked]: content,
    "tools/README.md": content,
  };
  const root = fixture(t, files);
  execFileSync("git", ["init", "-q"], { cwd: root });
  execFileSync("git", ["add", "--", tracked, "tools/README.md", "libs"], {
    cwd: root,
  });

  const all = checkSdkImports(root);
  assert.deepEqual(
    all.violations.map(({ file }) => file),
    [tracked],
  );

  const selected = checkSdkImports(root, [
    join(root, untracked),
    "tools/README.md",
  ]);
  assert.equal(selected.files, 1);
  assert.deepEqual(
    selected.violations.map(({ file }) => file),
    [untracked],
  );
});
