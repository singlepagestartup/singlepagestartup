/**
 * BDD Suite: clean framework distribution and effective component entrypoints.
 *
 * Given: a framework source tree with public packages and extension layers.
 * When: the framework distribution audit runs.
 * Then: it reports source files that bypass inheritance or ship project behavior.
 */
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, relative } from "node:path";
import { test } from "node:test";
import { checkFrameworkStartup } from "./framework-startup.mjs";

const entity = "libs/modules/billing/models/wallet";
const component = `${entity}/frontend/component/src/lib`;
const markdown = `${entity}/frontend/markdown/src/lib`;
const client = `${entity}/sdk/client/src/lib`;
const model = `${entity}/sdk/model/src/lib`;
const service = `${entity}/backend/app/api/src/lib/service`;
const controller = `${entity}/backend/app/api/src/lib/controller`;
const database = `${entity}/backend/repository/database/src/lib`;
const relation = "libs/modules/billing/relations/transactions-to-wallets";
const relationForm = `${relation}/frontend/component/src/lib/singlepage/admin-v2/form`;

function check(changes = {}) {
  const root = mkdtempSync(join(tmpdir(), "sps-framework-startup-"));
  const files = {
    [`${component}/startup/interface.ts`]:
      "export type IComponentProps = never;",
    [`${component}/startup/variants.ts`]: "export const variants = {};",
    [`${markdown}/startup/variants.ts`]:
      "export const content = { variants: {} } satisfies IMarkdownModelOverride;",
    [`${client}/startup/index.ts`]: `import { api as parentApi, type IProps as IParentProps } from "../singlepage";
      export const api = { ...parentApi };
      export type IProps = IParentProps & {};`,
    [`${model}/variants/startup.ts`]: `import { variants as parentVariants } from "./singlepage";
      export * from "./singlepage";
      export const variants = parentVariants;`,
    [`${model}/startup/labels.json`]: "{}",
    [`${service}/singlepage/index.ts`]: "export class Service {}",
    [`${service}/startup/index.ts`]: `import { Service as ParentService } from "../singlepage";
      export class Service extends ParentService {}`,
    [`${controller}/singlepage/index.ts`]: "export class Controller {}",
    [`${controller}/startup/index.ts`]: `import { Controller as ParentController } from "../singlepage";
      export class Controller extends ParentController { constructor(service) { super(service); } }`,
    [`${database}/fields/startup.ts`]: `import { fields as parentFields } from "./singlepage";
      export const fields = { ...parentFields };`,
    [`${database}/constraints/startup.ts`]: `import { constraints as parentConstraints, type IConstraintColumns as ParentColumns } from "./singlepage";
      export interface IConstraintColumns extends ParentColumns {}
      export function constraints(table: IConstraintColumns) { return [...parentConstraints(table)]; }`,
    ...changes,
  };
  try {
    for (const [file, contents] of Object.entries(files)) {
      const target = join(root, file);
      mkdirSync(dirname(target), { recursive: true });
      writeFileSync(target, contents);
    }
    return checkFrameworkStartup(root);
  } finally {
    rmSync(root, { force: true, recursive: true });
  }
}

test("accepts empty extension declarations, transparent DI and inherited database contracts", () => {
  const result = check({
    [`${service}/startup/index.ts`]: `import { Service as ParentService, createService as createParentService, createSelector } from "../singlepage";
      export class Service extends ParentService {}
      export const select = createSelector(Service);
      export function createService(assembly) { return createParentService(assembly, Service); }`,
  });
  assert.equal(result.checked, 10);
  assert.deepEqual(result.violations, []);
});

test("rejects framework implementations in Startup registries, SDK, database and backend", () => {
  const populated = {
    [`${component}/startup/variants.ts`]: `import { Component } from "./default"; export const variants = { default: Component };`,
    [`${component}/startup/default/Component.tsx`]:
      "export function Component() { return <div/>; }",
    [`${markdown}/startup/variants.ts`]:
      "export const content = { variants: { default: false } };",
    [`${client}/startup/index.ts`]: `import { api as parentApi } from "../singlepage";
      export const api = parentApi;
      export const useAdminRecord = api.findAdminRecord;`,
    [`${model}/variants/startup.ts`]: "export const variants = ['default'];",
    [`${model}/startup/labels.json`]: '{"en":{"status":"Active"}}',
    [`${database}/fields/startup.ts`]: `import { fields as parentFields } from "./singlepage";
      export const fields = { ...parentFields, status: text() };`,
    [`${database}/constraints/startup.ts`]: `export function constraints(table) { return [unique(table.id)]; }`,
    [`${service}/startup/index.ts`]: `import { Service as ParentService } from "../singlepage";
      export class Service extends ParentService { async handle() { return new Request("https://example.test"); } }`,
  };
  const result = check(populated);
  assert.deepEqual(
    new Set(result.violations.map(({ file }) => file)),
    new Set(Object.keys(populated)),
  );
});

test("rejects direct Singlepage imports of private project readers and registries", () => {
  const file = `${component}/singlepage/admin-v2/table/ClientComponent.tsx`;
  const result = check({
    [file]: `import { Component } from "@sps/billing/models/currency/frontend/component/src/lib/startup/admin-v2/select-input/client";
      export const load = () => import("../../../startup/admin-v2/select-input/client");
      export { variants } from "../../../startup/variants";`,
  });
  assert.deepEqual(
    result.violations.map(({ file }) => file),
    [file, file, file],
  );
});

test("reports alternate source entrypoints for model and relation component packages", () => {
  const alternateEntrypoints = {
    [`${entity}/frontend/component/admin-v2-select-input.ts`]:
      'export { Component } from "./src/lib/singlepage/admin-v2/select-input";',
    [`${relation}/frontend/component/form.js`]:
      'export { Component } from "./src/lib/singlepage/admin-v2/form";',
    [`${relation}/frontend/component/picker/index.ts`]:
      'export { Component } from "../src/lib/singlepage/admin-v2/select-input";',
  };
  const result = check({
    ...alternateEntrypoints,
    [`${entity}/frontend/component/index.ts`]:
      'export { Component } from "./src/lib";',
    [`${entity}/frontend/component/admin-v2-select-input.spec.tsx`]:
      'import { Component } from "./src/lib/singlepage/admin-v2/select-input";',
    "libs/modules/billing/frontend/component/overview.ts":
      "export function Component() {}",
  });
  assert.deepEqual(
    new Set(result.violations.map(({ file }) => file)),
    new Set(Object.keys(alternateEntrypoints)),
  );
});

test("reports runtime imports of private model and relation components from an Admin V2 relation form", () => {
  const file = `${relationForm}/ClientComponent.tsx`;
  const wallet = "@sps/billing/models/wallet/frontend/component";
  const foreignRelation =
    "@sps/billing/relations/wallets-to-currencies/frontend/component";
  const relativeWalletClient = relative(
    dirname(file),
    `${component}/singlepage/admin-v2/select-input/client`,
  );
  const privateImports = [
    `import { Component } from "${wallet}/admin-v2-select-input";`,
    `import { Component as Reader, type IProps } from "${wallet}/src/lib/singlepage/admin-v2/select-input/client";`,
    `export { Component as Picker } from "${foreignRelation}/src/lib";`,
    `export const load = () => import("${relativeWalletClient}");`,
    'const StartupWidget = require("@sps/startup/models/widget/frontend/component/src/lib/singlepage/default");',
    `import "${wallet}/src/lib/singlepage/admin-v2/select-input";`,
    `import Wallet = require("${wallet}/src/lib/singlepage/admin-v2/select-input");`,
  ];
  assert.deepEqual(
    check({ [file]: privateImports.join("\n") }).violations.map(
      ({ file, line }) => ({ file, line }),
    ),
    privateImports.map((_, index) => ({ file, line: index + 1 })),
  );
});

test("accepts effective endpoint components, local and shared readers, type-only references and form tests", () => {
  const file = `${relationForm}/ClientComponent.tsx`;
  const wallet = "@sps/billing/models/wallet/frontend/component";
  const relativePublicWallet = relative(
    dirname(file),
    `${entity}/frontend/component/index.ts`,
  );
  const result = check({
    [file]: `import { Component as Wallet } from "${wallet}";
      import { Component as RelativeWallet } from "${relativePublicWallet}";
      import { Component as Widget } from "@sps/startup/models/widget/frontend/component";
      import { Component as LocalPicker } from "../../select-input";
      import { Component as OwnReader } from "@sps/billing/relations/transactions-to-wallets/frontend/component/src/lib/singlepage/admin-v2/form";
      import { SchemaForm } from "@sps/shared-frontend-components/singlepage/admin-v2/form/schema";
      import type { IComponentProps } from "${wallet}/src/lib/singlepage/admin-v2/select-input/interface";
      import { type IInlineProps } from "${wallet}/src/lib/singlepage/admin-v2/select-input/interface";
      import { ILegacyProps } from "${wallet}/src/lib/singlepage/admin-v2/select-input/interface";
      export type Props = ILegacyProps;
      export { type IType } from "${wallet}/src/lib/singlepage/admin-v2/select-input/interface";
      export type WalletProps = import("${wallet}/src/lib/singlepage/admin-v2/select-input/interface").IComponentProps;
      export function Component() { return <Wallet variant="admin-v2-select-input"/>; }`,
    [`${relationForm}/index.spec.tsx`]: `import { variants } from "${wallet}/src/lib/singlepage/variants";`,
    [`${relationForm}/__fixtures__/picker.tsx`]: `import { Component } from "${wallet}/src/lib/singlepage/admin-v2/select-input/client";`,
    "libs/modules/startup/models/widget/frontend/component/index.ts":
      'export { Component } from "./src/lib";',
    "libs/modules/startup/models/widget/frontend/component/src/lib/singlepage/default/Component.tsx":
      "export function Component() { return <div/>; }",
  });
  assert.deepEqual(result.violations, []);
});

test("accepts the Startup business module in Singlepage and keeps project overrides outside the framework audit", () => {
  const result = check({
    "libs/modules/startup/models/widget/frontend/component/src/lib/singlepage/default/Component.tsx":
      "export function Component() { return <div/>; }",
    [`${component}/singlepage/default/Component.tsx`]: `import { Component } from "@sps/startup/models/widget/frontend/component";
      export { Component };`,
    [`${component}/singlepage/default/startup/widget/Component.tsx`]:
      "export function Component() { return <div/>; }",
    [`${component}/singlepage/default/startup/widget/singlepage/variants.ts`]:
      "export const variants = { default: Custom };",
    [`${component}/singlepage/default/startup/widget/startup/variants.ts`]:
      "export const variants = {};",
    [`${component}/singlepage/default/startup/widget/variants.ts`]:
      'import { variants as base } from "./singlepage/variants"; import { variants as overrides } from "./startup/variants"; export const variants = { ...base, ...overrides };',
    [`downstream/${component}/startup/variants.ts`]:
      "export const variants = { default: Custom };",
    [`downstream/${service}/startup/index.ts`]:
      "export class Service extends ParentService { find() { return []; } }",
  });
  assert.deepEqual(result.violations, []);
});

test("audits runtime extension registries beyond entity packages", () => {
  const studio = "apps/studio/modules/startup/widget/startup/variants.ts";
  const host = "apps/host/app/api/example/component/startup/interface.ts";
  const mcp = "apps/mcp/content-management/startup/index.ts";
  const telegram = "apps/telegram/src/lib/service/startup/index.ts";
  const result = check({
    [studio]: "export const variants = { default: Custom };",
    [host]: "export type IComponentProps = { id: string };",
    [mcp]: "export const startup = { tools: [customTool] };",
    [telegram]: `import { Service as ParentService } from "../singlepage";
      export class Service extends ParentService { start() {} }`,
    "apps/studio/workspace/modules/example/startup/variants.ts":
      "export const variants = { default: CustomerComponent };",
    "apps/telegram/src/lib/startup.ts": "export function start() {}",
  });
  assert.deepEqual(
    new Set(result.violations.map(({ file }) => file)),
    new Set([studio, host, mcp, telegram]),
  );
});

test("accepts Studio props derived from its empty Startup registry", () => {
  const studio = "apps/studio/modules/startup/widget/startup";
  const result = check({
    [`${studio}/variants.ts`]: "export const variants = {};",
    [`${studio}/interface.ts`]: `import type { variants } from "./variants";
      export type IComponentProps = { [Variant in keyof typeof variants]: { variant: Variant } }[keyof typeof variants];`,
  });
  assert.deepEqual(result.violations, []);
});

const shared = "libs/shared/ui/adapter/src/lib/wrappers/error-boundary/error";
const middleware = "libs/middlewares/src/lib/revalidation/routes";
const messages = "libs/shared/utils/src/lib/telegram-bot-service-messages";

test("accepts empty shared and middleware extensions including type-only route declarations", () => {
  const result = check({
    [`${shared}/startup/index.tsx`]: "export const variants = {};",
    [`${middleware}/startup.ts`]: `import { IRouteRule } from "@sps/shared-utils";
      export const notRevalidatingRoutes: IRouteRule[] = [];`,
    [`${messages}/startup.ts`]: "export const util = {};",
    "libs/shared/configuration/src/lib/internationalization/startup.ts": `interface ILanguage { title: string; code: string; }
      export const languages: ILanguage[] = [];
      export const defaultLanguageCode: string | undefined = undefined;`,
    "libs/shared/utils/src/lib/__fixtures__/startup.ts":
      "export const util = { fixture: true };",
    "libs/middlewares/fixtures/src/lib/startup/handler.ts":
      "export function handler() {}",
  });
  assert.equal(result.checked, 14);
  assert.deepEqual(result.violations, []);
});

test("detects a rendered Shared wrapper, default messages and middleware rules reintroduced in Startup", () => {
  const populated = {
    [`${shared}/startup/index.tsx`]: `export function Component() { return <div>Error</div>; }
      export const variants = { default: Component };`,
    [`${messages}/startup.ts`]:
      'export const util = { welcome: { en: "Welcome" } };',
    [`${middleware}/startup.ts`]:
      "export const notRevalidatingRoutes = [{ regexPath: /internal/ }];",
    "libs/shared/utils/src/lib/another/startup/index.ts":
      'import "./initialize"; export const values = {};',
  };
  assert.deepEqual(
    new Set(check(populated).violations.map(({ file }) => file)),
    new Set(Object.keys(populated)),
  );
});
