import type { IContentSdkAdapter } from "../../apps/mcp/lib/content-management/types";

export interface IWidgetCutoverTarget {
  hostLinkId: string;
  rbacWidgetId: string;
  websiteBuilderWidgetId: string;
  crmFormId?: string;
  crmWidgetId?: string;
}
export interface IWidgetCutoverOperation {
  entity: string;
  id: string;
  before: Record<string, unknown> | null;
  data: Record<string, unknown>;
  result?: Record<string, unknown>;
  selector?: Record<string, unknown>;
  referenceId?: string;
  rolledBack?: boolean;
  /** Security classifications remain active when reverting presentation changes. */
  retainOnRollback?: boolean;
}
export interface IWidgetCutoverManifest {
  schema:
    | "sps.ai-chat-widget-cutover.v1"
    | "sps.ecommerce-widget-cutover.v1"
    | "sps.social-widget-cutover.v1"
    | "sps.framework-widget-cutover.v1"
    | "sps.platform-example-cutover.v1";
  createdAt: string;
  apiOrigin?: string;
  hostBindings?: Pick<
    IWidgetCutoverTarget,
    "hostLinkId" | "websiteBuilderWidgetId" | "rbacWidgetId"
  >[];
  status: "prepared" | "applying" | "applied" | "rolling-back" | "rolled-back";
  checks: { entity: string; record: Record<string, unknown> }[];
  operations: IWidgetCutoverOperation[];
  publicPermissionIds?: string[];
}
export type IWidgetCutoverAdapter = (
  entity: string,
) => Promise<IContentSdkAdapter>;
type IData = Record<string, any>;

function canonical(value: unknown): string {
  if (value instanceof Date) return JSON.stringify(value.toISOString());
  if (Array.isArray(value)) return `[${value.map(canonical).join(",")}]`;
  if (value && typeof value === "object")
    return `{${Object.entries(value)
      .sort(([a], [b]) => a.localeCompare(b))
      .filter(([, v]) => v !== undefined)
      .map(([k, v]) => `${JSON.stringify(k)}:${canonical(v)}`)
      .join(",")}}`;
  return JSON.stringify(value) ?? "undefined";
}
function matches(record: IData, data: IData) {
  return Object.entries(data).every(
    ([key, value]) => canonical(record[key]) === canonical(value),
  );
}
async function find(
  adapter: IWidgetCutoverAdapter,
  entity: string,
  filters: IData,
) {
  const sdk = await adapter(entity);
  const records = await sdk.find({
    params: {
      filters: {
        and: Object.entries(filters).map(([column, value]) => ({
          column,
          method: "eq",
          value,
        })),
      },
      limit: 101,
    },
  });

  return records ?? [];
}
async function read(
  adapter: IWidgetCutoverAdapter,
  entity: string,
  id: string,
): Promise<IData | undefined> {
  const records = await find(adapter, entity, { id });
  if (records.length > 1) throw new Error(`Ambiguous ${entity}:${id}`);
  return records[0];
}

async function assertSinglePresentationRoot(
  adapter: IWidgetCutoverAdapter,
  binding: Pick<
    IWidgetCutoverTarget,
    "hostLinkId" | "websiteBuilderWidgetId" | "rbacWidgetId"
  >,
) {
  const host = await read(
    adapter,
    "host.widgets-to-external-widgets",
    binding.hostLinkId,
  );
  if (!host) throw new Error("Host link is unavailable");
  const siblings = await find(adapter, "host.widgets-to-external-widgets", {
    widgetId: host.widgetId,
  });
  if (siblings.length >= 101)
    throw new Error("Host links require pagination before transfer");
  let linkedContent;
  if (binding.rbacWidgetId) {
    linkedContent = await find(
      adapter,
      "rbac.widgets-to-website-builder-module-widgets",
      {
        widgetId: binding.rbacWidgetId,
      },
    );
  } else {
    linkedContent = [];
  }
  if (linkedContent.length >= 101)
    throw new Error("Content links require pagination before transfer");
  const presentationIds = new Set([
    binding.websiteBuilderWidgetId,
    ...linkedContent.map((link) => link.websiteBuilderModuleWidgetId),
  ]);
  const duplicates = siblings.filter(
    (link) =>
      link.id !== host.id &&
      link.variant !== "hidden" &&
      link.externalModule === "website-builder" &&
      presentationIds.has(link.externalWidgetId),
  );
  if (duplicates.length)
    throw new Error(
      `Host Widget also renders this presentation directly: ${duplicates.map((link) => link.id).join(", ")}. Review and mark obsolete direct associations hidden before transfer; preserve the Website Builder Widget.`,
    );
}

/** Read-only preparation. Before records and all generated IDs are persisted before any mutation. */
function updatePayload(current: IData, patch: IData) {
  return Object.fromEntries(
    Object.entries({ ...current, ...patch }).filter(
      ([key]) => !["id", "createdAt", "updatedAt"].includes(key),
    ),
  );
}

/** Backward-compatible recovery for an already prepared v1 manifest. */
function creationSelector(operation: IWidgetCutoverOperation): IData {
  if (operation.selector) return operation.selector;
  if (typeof operation.data.slug === "string")
    return { slug: operation.data.slug };
  const fields: Record<string, string[]> = {
    "rbac.permission": ["type", "method", "path"],
    "rbac.widgets-to-website-builder-module-widgets": [
      "widgetId",
      "websiteBuilderModuleWidgetId",
    ],
    "rbac.widgets-to-crm-module-widgets": ["widgetId", "crmModuleWidgetId"],
    "crm.widgets-to-forms": ["widgetId", "formId"],
    "crm.forms-to-steps": ["formId", "stepId"],
    "crm.steps-to-inputs": ["stepId", "inputId"],
    "crm.inputs-to-options": ["inputId", "optionId"],
    "rbac.roles-to-permissions": ["roleId", "permissionId"],
  };
  const keys = fields[operation.entity];
  if (!keys || keys.some((key) => operation.data[key] === undefined))
    throw new Error("Manifest create operation has no recoverable selector");
  return Object.fromEntries(keys.map((key) => [key, operation.data[key]]));
}
function replaceReference(value: unknown, from: string, to: string): any {
  if (value === from) return to;
  if (Array.isArray(value))
    return value.map((item) => replaceReference(item, from, to));
  if (value && typeof value === "object")
    return Object.fromEntries(
      Object.entries(value).map(([key, item]) => [
        key,
        replaceReference(item, from, to),
      ]),
    );
  return value;
}
function adoptCreatedId(
  manifest: IWidgetCutoverManifest,
  operation: IWidgetCutoverOperation,
  id: string,
) {
  const reference = operation.id;
  operation.referenceId ??= reference;
  operation.id = id;
  for (const pending of manifest.operations) {
    pending.data = replaceReference(pending.data, reference, id);
    if (pending.selector)
      pending.selector = replaceReference(pending.selector, reference, id);
  }
  if (manifest.publicPermissionIds)
    manifest.publicPermissionIds = manifest.publicPermissionIds.map((value) =>
      value === reference ? id : value,
    );
}

/** Resumable application; persist() is called before writes and after every readback. */
export async function applyWidgetCutover(
  manifest: IWidgetCutoverManifest,
  adapter: IWidgetCutoverAdapter,
  persist: (manifest: IWidgetCutoverManifest) => Promise<void>,
) {
  if (
    ![
      "sps.ai-chat-widget-cutover.v1",
      "sps.ecommerce-widget-cutover.v1",
      "sps.social-widget-cutover.v1",
      "sps.framework-widget-cutover.v1",
      "sps.platform-example-cutover.v1",
    ].includes(manifest.schema) ||
    ["rolling-back", "rolled-back"].includes(manifest.status)
  )
    throw new Error("Cannot apply this manifest");
  for (const binding of manifest.hostBindings ?? [])
    await assertSinglePresentationRoot(adapter, binding);
  for (const check of manifest.checks) {
    if (
      manifest.status !== "prepared" &&
      manifest.operations.some(
        (operation) =>
          operation.before &&
          operation.entity === check.entity &&
          operation.id === check.record.id,
      )
    )
      continue;
    const current = await read(adapter, check.entity, String(check.record.id));
    if (canonical(current) !== canonical(check.record))
      throw new Error(
        `Stale before manifest: ${check.entity}:${check.record.id}`,
      );
  }
  const stats = { created: 0, updated: 0, recovered: 0, skipped: 0 };
  manifest.status = "applying";
  await persist(manifest);
  for (const operation of manifest.operations) {
    if (operation.entity === "host.widgets-to-external-widgets") {
      for (const permissionId of manifest.publicPermissionIds ?? []) {
        if (
          (await find(adapter, "rbac.roles-to-permissions", { permissionId }))
            .length
        )
          throw new Error(
            "Configuration GET permission became role-bound before Host cutover",
          );
      }
    }
    const api = await adapter(operation.entity);
    const current = await read(adapter, operation.entity, operation.id);
    if (operation.result) {
      if (canonical(current) !== canonical(operation.result))
        throw new Error("Applied record was changed after cutover");
      stats.skipped++;
      continue;
    }
    if (!operation.before) {
      operation.selector ??= creationSelector(operation);
      const expected = { ...operation.data };
      delete expected.id;
      let created = current;
      if (!created) {
        const candidates = await find(
          adapter,
          operation.entity,
          operation.selector,
        );
        if (candidates.length > 1)
          throw new Error("Ambiguous create recovery selector");
        created = candidates[0];
      }
      if (created && !matches(created, expected))
        throw new Error("Create recovery matched a different configuration");
      if (!created) {
        created = await api.create({ data: expected });
        stats.created++;
      } else stats.recovered++;
      if (!created?.id || !matches(created, expected))
        throw new Error(
          "Create response did not identify the prepared configuration; retry the same manifest",
        );
      // Standard CRUD discards client IDs. Persist the server ID and every dependent
      // reference before proceeding; unknown outcomes are recovered by this selector.
      adoptCreatedId(manifest, operation, String(created.id));
      await persist(manifest);
    } else if (!matches(current ?? {}, operation.data)) {
      if (canonical(current) !== canonical(operation.before))
        throw new Error("Record changed before cutover update");
      await api.update({
        id: operation.id,
        data: updatePayload(current!, operation.data),
      });
      stats.updated++;
    }
    const saved = await read(adapter, operation.entity, operation.id);
    if (!saved || !matches(saved, operation.data))
      throw new Error("Cutover readback failed");
    operation.result = saved;
    await persist(manifest);
  }
  manifest.status = "applied";
  await persist(manifest);
  return stats;
}

/** Restore exact old Host links and updates. Additive records stay for safe rollback/reapply. */
export async function rollbackWidgetCutover(
  manifest: IWidgetCutoverManifest,
  adapter: IWidgetCutoverAdapter,
  persist: (manifest: IWidgetCutoverManifest) => Promise<void>,
) {
  if (
    ![
      "sps.ai-chat-widget-cutover.v1",
      "sps.ecommerce-widget-cutover.v1",
      "sps.social-widget-cutover.v1",
      "sps.framework-widget-cutover.v1",
      "sps.platform-example-cutover.v1",
    ].includes(manifest.schema)
  )
    throw new Error("Unknown manifest schema");
  manifest.status = "rolling-back";
  await persist(manifest);
  for (const operation of [...manifest.operations].reverse()) {
    if (!operation.before || operation.rolledBack || operation.retainOnRollback)
      continue;
    const current = await read(adapter, operation.entity, operation.id);
    if (
      matches(
        current ?? {},
        Object.fromEntries(
          Object.keys(operation.data).map((key) => [
            key,
            operation.before![key],
          ]),
        ),
      )
    ) {
      operation.rolledBack = true;
      await persist(manifest);
      continue;
    }
    if (!current || !matches(current, operation.data))
      throw new Error(
        "Refusing to overwrite a concurrent edit during rollback",
      );
    const data = Object.fromEntries(
      Object.keys(operation.data).map((key) => [key, operation.before![key]]),
    );
    await (
      await adapter(operation.entity)
    ).update({ id: operation.id, data: updatePayload(current!, data) });
    const restored = await read(adapter, operation.entity, operation.id);
    if (!restored || !matches(restored, data))
      throw new Error("Rollback readback failed");
    operation.rolledBack = true;
    await persist(manifest);
  }
  manifest.status = "rolled-back";
  await persist(manifest);
}

export function cutoverApiOrigin(
  apiServiceUrl: string,
  allowedApiOrigin?: string,
) {
  const origin = new URL(apiServiceUrl);
  if (
    !["http:", "https:"].includes(origin.protocol) ||
    origin.username ||
    origin.password ||
    origin.pathname !== "/" ||
    origin.search ||
    origin.hash
  )
    throw new Error("Cutover API must be a credential-free HTTP origin");
  const local = ["localhost", "127.0.0.1", "[::1]"].includes(origin.hostname);
  if (
    !local &&
    (origin.protocol !== "https:" || allowedApiOrigin !== origin.origin)
  )
    throw new Error(
      "Remote cutover requires HTTPS and --allow-api-origin with the exact API origin",
    );
  return origin;
}
