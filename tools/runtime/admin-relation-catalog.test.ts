import { expect, mock, test } from "bun:test";
import { join } from "node:path";
import { getTableColumns } from "drizzle-orm";
import { Table as Transaction } from "../../libs/modules/billing/models/transaction/backend/repository/database";
import {
  editableOrderFileVariants,
  isEditableOrderFileLink,
} from "../../libs/modules/ecommerce/relations/orders-to-file-storage-module-files/sdk/model";
import { relationCatalog } from "../../apps/host/src/components/admin-v2/relations/catalog";
import type { IAdminModule } from "../../apps/host/src/components/admin-v2/relations/interface";
import ts from "typescript";
import { generateAdminRelationFiles } from "./admin-relation-catalog";

test("the catalog and SDK readers match the mounted repository schemas", async () => {
  const generated = await generateAdminRelationFiles();
  for (const [path, content] of Object.entries(generated)) {
    expect(await Bun.file(join(import.meta.dir, "../..", path)).text()).toBe(
      content,
    );
  }
});

test("Edit resolves every writable Admin V2 form and preserves read-only bindings", async () => {
  // Bun loads both branches of shared readers outside the Next.js runtime.
  mock.module("server-only", () => ({}));
  mock.module("client-only", () => ({}));
  const { adminModules } =
    await import("../../apps/host/src/components/admin-v2/relations/bindings");
  const { editorForm } =
    await import("../../apps/host/src/components/admin-v2/relations/editor");
  const { editorPolicies } =
    await import("../../apps/host/src/components/admin-v2/relations/editorPolicies");
  for (const [module, owner] of Object.entries<IAdminModule>(adminModules)) {
    const policy = editorPolicies[module];
    for (const [name, Model] of Object.entries(owner.modelForms)) {
      const selected = editorForm({ module, kind: "model", name });
      if (!Model || Model.readOnly || policy?.model?.[name] === false) {
        expect(selected).toBeUndefined();
      } else {
        expect(selected?.Model).toBe(Model);
      }
    }
    for (const [name, binding] of Object.entries(owner.relationBindings)) {
      const selected = editorForm({ module, kind: "relation", name });
      if (
        !binding?.renderForm ||
        binding.editable === false ||
        policy?.relation?.[name] === false
      ) {
        expect(selected).toBeUndefined();
      } else {
        expect(selected?.renderForm).toBe(binding.renderForm);
        expect(selected?.canEdit).toBe(binding.canEdit);
      }
    }
  }
}, 30_000);

test("Billing Transaction stores scalar facts and identifies participants through relations", () => {
  const columns = Object.entries(getTableColumns(Transaction));
  const embeddedRecords = columns.filter(([, column]) =>
    ["json", "array"].includes(column.dataType),
  );
  expect(embeddedRecords.map(([name]) => name)).toEqual([]);
  const identifiers = columns.filter(
    ([name, column]) => column.getSQLType() === "uuid" || /Ids?$/.test(name),
  );
  expect(
    identifiers.map(([name, column]) => [name, column.getSQLType()]),
  ).toEqual([
    ["id", "uuid"],
    ["providerInvoicePaymentId", "text"],
    ["providerChargeId", "text"],
    ["providerBalanceTransactionId", "text"],
  ]);
});

test("each pair of business entities has one registered relation", () => {
  const owners = new Map<string, Set<string>>();
  for (const relation of relationCatalog) {
    if (relation.kind !== "relation") continue;
    const endpointNames = (column: string | undefined) =>
      relation.fields
        .filter((field) => field.column === column)
        .map((field) => [field.module, field.kind, field.name].join("/"));
    const left = endpointNames(relation.left);
    const right = endpointNames(relation.right);
    expect(left.length).toBeGreaterThan(0);
    expect(right.length).toBeGreaterThan(0);
    for (const source of left) {
      for (const target of right) {
        const pair = [source, target].sort().join(" ↔ ");
        const names = owners.get(pair) ?? new Set<string>();
        names.add(relation.module + "/" + relation.name);
        owners.set(pair, names);
      }
    }
  }
  const duplicates = Array.from(owners, ([pair, names]) => ({
    pair,
    relations: Array.from(names),
  })).filter(({ relations }) => relations.length > 1);
  expect(duplicates).toEqual([]);
});

test("each mounted association has one owner table and preserves its editing capability", async () => {
  const generated = await generateAdminRelationFiles();
  const sources = new Set(
    relationCatalog.map(({ module, name }) => `${module}/${name}`),
  );
  const editableRelations = new Set<string>(
    relationCatalog
      .filter(({ kind }) => kind === "relation")
      .map(({ module, name }) => `${module}/${name}`),
  );
  for (const [file, content] of Object.entries(generated)) {
    const module = file.match(
      /^libs\/modules\/([^/]+)\/.*\/relations\/singlepage\.tsx$/,
    )?.[1];
    if (!module) continue;
    const sourceFile = ts.createSourceFile(
      file,
      content,
      ts.ScriptTarget.Latest,
    );
    for (const statement of sourceFile.statements) {
      if (!ts.isVariableStatement(statement)) continue;
      for (const declaration of statement.declarationList.declarations) {
        if (declaration.name.getText(sourceFile) !== "relationBindings")
          continue;
        const table = declaration.initializer;
        expect(table && ts.isObjectLiteralExpression(table)).toBe(true);
        if (!table || !ts.isObjectLiteralExpression(table)) continue;
        for (const property of table.properties) {
          const name = property.name;
          if (!name || (!ts.isStringLiteral(name) && !ts.isIdentifier(name))) {
            throw new Error(`Invalid binding name in ${file}`);
          }
          expect(sources.delete(`${module}/${name.text}`)).toBe(true);
          const id = `${module}/${name.text}`;
          const writable = editableRelations.delete(id);
          if (!writable) continue;
          if (
            !ts.isPropertyAssignment(property) ||
            !ts.isCallExpression(property.initializer)
          ) {
            throw new Error(`Invalid relation binding for ${id}`);
          }
          const call = property.initializer;
          expect(call.expression.getText(sourceFile)).toBe("relationTable");
          const options = call.arguments[1];
          const generatedForm =
            options &&
            ts.isObjectLiteralExpression(options) &&
            options.properties.some(
              (option) => option.name?.getText(sourceFile) === "renderForm",
            );
          expect(Boolean(generatedForm)).toBe(writable);
        }
      }
    }
    expect(content).not.toContain("import(");
  }
  expect(sources.size).toBe(0);
  expect(editableRelations.size).toBe(0);
});

test("the order file editor permits ordinary attachments and preserves workflow records", () => {
  expect(editableOrderFileVariants).toEqual([
    "default",
    "attachment-default",
    "hidden",
  ]);
  for (const variant of editableOrderFileVariants) {
    expect(isEditableOrderFileLink({ variant })).toBe(true);
  }
  for (const variant of [
    "receipt-default",
    "receipt-private",
    "receipt-template",
    "result-preview",
    "result-original",
  ]) {
    expect(isEditableOrderFileLink({ variant })).toBe(false);
  }
});

test("separate Subject roles and store-owned funnels keep their relation endpoints", () => {
  const storeLinks = relationCatalog.find(
    ({ module, name }) =>
      module === "rbac" && name === "subjects-to-ecommerce-module-stores",
  );
  expect(storeLinks?.fields).toMatchObject([
    { column: "subjectId", name: "subject", label: "Subject" },
    { column: "ecommerceModuleStoreId", name: "store", label: "Store" },
  ]);

  const customer = relationCatalog.find(
    ({ module, name }) =>
      module === "rbac" &&
      name === "subjects-to-ecommerce-module-stores-to-subjects",
  );
  expect(customer?.fields.map(({ name }) => name).sort()).toEqual([
    "subject",
    "subjects-to-ecommerce-module-stores",
  ]);
  const ownership = relationCatalog.find(
    ({ module, name }) =>
      module === "ecommerce" && name === "stores-to-crm-module-funnels",
  );
  expect(ownership?.kind).toBe("relation");
  expect(ownership?.fields).toEqual(
    expect.arrayContaining([
      expect.objectContaining({
        column: "storeId",
        module: "ecommerce",
        name: "store",
      }),
      expect.objectContaining({
        column: "funnelId",
        module: "crm",
        name: "funnel",
      }),
    ]),
  );
  expect(relationCatalog).not.toContainEqual(
    expect.objectContaining({ module: "crm", name: "funnel" }),
  );
});

test("the Subject endpoint opens the linked participant even for a provider owner", () => {
  const identities = relationCatalog.find(
    ({ module, name }) =>
      module === "rbac" && name === "subjects-to-identities",
  );
  expect(identities).toMatchObject({ left: "subjectId", right: "identityId" });
  expect(identities?.fields.map(({ column }) => column)).toEqual([
    "subjectId",
    "identityId",
  ]);
});

test("Wallet currency policy is separate from wallet currency balances", () => {
  const wallet = relationCatalog.find(
    ({ module, name }) => module === "billing" && name === "wallet",
  );
  expect(wallet).toMatchObject({
    kind: "model",
    fields: [
      {
        column: "allowedCurrencyIds",
        module: "billing",
        name: "currency",
        label: "Allowed currencies",
        many: true,
      },
    ],
  });
  const balance = relationCatalog.find(
    ({ module, name }) =>
      module === "billing" && name === "wallets-to-currencies",
  );
  expect(
    balance?.fields.find(({ column }) => column === "currencyId"),
  ).not.toHaveProperty("many");
});

test("association rows expose their variant and standalone models have no relation role", () => {
  const subjectStore = relationCatalog.find(
    ({ module, name }) =>
      module === "rbac" && name === "subjects-to-ecommerce-module-stores",
  );
  const storeWallet = relationCatalog.find(
    ({ module, name }) =>
      module === "ecommerce" && name === "stores-to-billing-module-wallets",
  );
  const order = relationCatalog.find(
    ({ module, name }) => module === "ecommerce" && name === "order",
  );
  expect(subjectStore).toHaveProperty("roleColumn", "variant");
  expect(storeWallet).toHaveProperty("roleColumn", "variant");
  expect(order).not.toHaveProperty("roleColumn");
});

test("external widgets have a module discriminator and exactly one Host role", () => {
  const link = relationCatalog.find(
    ({ module, name }) =>
      module === "host" && name === "widgets-to-external-widgets",
  );
  const fields = link?.fields ?? [];
  expect(fields.filter(({ column }) => column === "widgetId")).toMatchObject([
    { module: "host", name: "widget", kind: "model" },
  ]);
  const external = fields.filter(({ column }) => column === "externalWidgetId");
  expect(external.length).toBeGreaterThan(1);
  for (const field of external) {
    expect(field).toMatchObject({
      name: "widget",
      discriminator: { column: "externalModule", value: field.module },
    });
  }
});

test("roles with the same entity name identify their modules", () => {
  const link = relationCatalog.find(
    ({ module, name }) =>
      module === "rbac" && name === "widgets-to-website-builder-module-widgets",
  );
  expect(link?.fields.map(({ label }) => label)).toEqual([
    "RBAC Widget",
    "Website Builder Widget",
  ]);

  for (const source of relationCatalog) {
    const labels = source.fields.map(({ label }) => label);
    expect(new Set(labels).size).toBe(labels.length);
  }
});

test("a foreign key can point at another relation", () => {
  const links = relationCatalog.find(
    ({ module, name }) =>
      module === "rbac" && name === "executions-to-crm-module-tasks-to-stages",
  );
  expect(links).toMatchObject({
    left: "executionId",
    right: "crmModuleTaskStageId",
  });
  expect(links?.fields).toMatchObject([
    { column: "executionId", module: "rbac", name: "execution" },
    {
      column: "crmModuleTaskStageId",
      kind: "relation",
      module: "crm",
      name: "tasks-to-stages",
    },
  ]);
});
