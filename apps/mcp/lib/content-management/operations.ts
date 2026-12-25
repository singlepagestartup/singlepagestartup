import { createHmac, randomBytes } from "node:crypto";
import {
  unwrapContentField,
  ContentCountInputSchema,
  ContentCreateInputSchema,
  ContentDeleteApplyInputSchema,
  ContentDeletePreviewInputSchema,
  ContentRestoreInputSchema,
  ContentDestroyPreviewInputSchema,
  ContentDestroyApplyInputSchema,
  ContentFindInputSchema,
  ContentGetByIdInputSchema,
  ContentModelCountInputSchema,
  ContentModelCreateInputSchema,
  ContentModelDeleteApplyInputSchema,
  ContentModelDeletePreviewInputSchema,
  ContentModelFindInputSchema,
  ContentModelGetByIdInputSchema,
  ContentModelSelectorSchema,
  ContentModelUpdateInputSchema,
  ContentRelationCountInputSchema,
  ContentRelationCreateInputSchema,
  ContentRelationDeleteApplyInputSchema,
  ContentRelationDeletePreviewInputSchema,
  ContentRelationFindInputSchema,
  ContentRelationGetByIdInputSchema,
  ContentRelationSelectorSchema,
  ContentRelationUpdateInputSchema,
  ContentUpdateInputSchema,
  IContentCreateInput,
  IContentDeleteApplyInput,
  IContentFindInput,
  IContentGetByIdInput,
  IContentUpdateInput,
  ILocalizedFieldUpdateInput,
  LocalizedFieldUpdateInputSchema,
} from "./schemas";
import { getMcpSdkOptions } from "./auth";
import { buildLocalizedFieldPatch } from "./localized-field";
import {
  additionalOperations,
  requireContentModelDescriptor,
  requireContentRelationDescriptor,
  requireContentEntityDescriptor,
  summarizeContentModules,
  summarizeContentEntity,
} from "./registry";
import {
  createFileStorageFileRecord,
  isFileStorageFileDescriptor,
} from "./file-storage";
import {
  IContentEntityDescriptor,
  IContentOperation,
  IContentQueryParams,
  IDeletePreview,
} from "./types";

export interface IContentOperationOptions {
  registry?: IContentEntityDescriptor[];
  authHeaders?: Record<string, string>;
}

// A connector restart invalidates pending previews. No record or credential
// is stored or included in the opaque value returned to the caller.
const confirmationKey = randomBytes(32);

function confirmationToken(
  operation: "delete" | "destroy",
  descriptor: IContentEntityDescriptor,
  id: string,
  record: Record<string, unknown>,
  options?: IContentOperationOptions,
) {
  if (
    record.id !== id ||
    (operation === "delete" && record.deletedAt != null)
  ) {
    throw new Error("Conflict error. The selected record changed");
  }
  return createHmac("sha256", confirmationKey)
    .update(
      JSON.stringify([
        operation,
        descriptor.kind,
        descriptor.module,
        descriptor.name,
        id,
        record,
        options?.authHeaders,
      ]),
    )
    .digest("base64url");
}

function modelSelectorToEntity(input: { module: string; model: string }) {
  return `${input.module}.${input.model}`;
}

function relationSelectorToEntity(input: { module: string; relation: string }) {
  return `${input.module}.${input.relation}`;
}

function publicSelector(descriptor: IContentEntityDescriptor) {
  return descriptor.kind === "model"
    ? { module: descriptor.module, model: descriptor.name }
    : { module: descriptor.module, relation: descriptor.name };
}

async function assertContentModelSelector(
  input: { module: string; model: string },
  options?: IContentOperationOptions,
) {
  await requireContentModelDescriptor(input, options?.registry);
}

async function assertContentRelationSelector(
  input: { module: string; relation: string },
  options?: IContentOperationOptions,
) {
  await requireContentRelationDescriptor(input, options?.registry);
}

function buildFindParams(input: IContentFindInput): IContentQueryParams {
  return {
    ...(input.deleted ? { deleted: input.deleted } : {}),
    ...(input.filters ? { filters: input.filters } : {}),
    ...(input.orderBy ? { orderBy: input.orderBy } : {}),
    ...(input.limit ? { limit: input.limit } : {}),
    ...(input.offset !== undefined ? { offset: input.offset } : {}),
  };
}

function buildCountParams(
  input: Pick<IContentFindInput, "filters" | "deleted">,
) {
  return {
    ...(input.deleted ? { deleted: input.deleted } : {}),
    ...(input.filters ? { filters: input.filters } : {}),
  };
}

function requireOperation(
  descriptor: IContentEntityDescriptor,
  operation: IContentOperation,
) {
  if (!descriptor.operations.includes(operation)) {
    throw new Error(
      `Validation error. ${descriptor.key} does not support ${operation}`,
    );
  }
}

function coerceJsonDateFields(
  descriptor: IContentEntityDescriptor,
  data: Record<string, unknown>,
) {
  const shape = descriptor.insertSchema.shape;
  const coerced = { ...data };

  Object.entries(shape).forEach(([field, schema]) => {
    if (unwrapContentField(schema)?.type !== "date") {
      return;
    }

    const value = coerced[field];

    if (value === undefined || value === null || value instanceof Date) {
      return;
    }

    if (typeof value !== "string") {
      throw new Error(
        `Validation error. Field "${field}" must be a valid ISO-8601 date string.`,
      );
    }

    const isIsoDateString = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/.test(value);
    const date = new Date(value);

    if (!isIsoDateString || Number.isNaN(date.getTime())) {
      throw new Error(
        `Validation error. Field "${field}" must be a valid ISO-8601 date string.`,
      );
    }

    coerced[field] = date;
  });

  return coerced;
}

function parseCreateData(
  descriptor: IContentEntityDescriptor,
  data: Record<string, unknown>,
) {
  const parsed = descriptor.insertSchema.safeParse(
    coerceJsonDateFields(descriptor, data),
  );

  if (!parsed.success) {
    throw new Error(parsed.error.message);
  }

  return parsed.data as Record<string, unknown>;
}

function parseUpdateData(
  descriptor: IContentEntityDescriptor,
  data: Record<string, unknown>,
) {
  const metadataSchema = descriptor.insertSchema.shape.metadata;
  const updateSchema = descriptor.insertSchema.partial();
  // This concurrency token is transport-only; never add it to stored fields.
  const parsed = (
    metadataSchema
      ? updateSchema.extend({ _expectedMetadata: metadataSchema.optional() })
      : updateSchema
  ).safeParse(coerceJsonDateFields(descriptor, data));

  if (!parsed.success) {
    throw new Error(parsed.error.message);
  }

  return parsed.data as Record<string, unknown>;
}

export function describeContentEntities(options?: IContentOperationOptions) {
  return {
    modules: summarizeContentModules(options?.registry),
    ...(!options?.registry ? { additionalOperations } : {}),
  };
}

export async function describeContentEntity(
  input: unknown,
  options?: IContentOperationOptions,
) {
  const parsed = ContentGetByIdInputSchema.pick({ entity: true }).safeParse(
    input,
  );

  if (!parsed.success) {
    throw new Error(parsed.error.message);
  }

  const descriptor = await requireContentEntityDescriptor(
    parsed.data.entity,
    options?.registry,
  );

  return summarizeContentEntity(descriptor);
}

export async function describeContentModel(
  input: unknown,
  options?: IContentOperationOptions,
) {
  const parsed = ContentModelSelectorSchema.safeParse(input);

  if (!parsed.success) {
    throw new Error(parsed.error.message);
  }

  const descriptor = await requireContentModelDescriptor(
    parsed.data,
    options?.registry,
  );

  return summarizeContentEntity(descriptor);
}

export async function describeContentRelation(
  input: unknown,
  options?: IContentOperationOptions,
) {
  const parsed = ContentRelationSelectorSchema.safeParse(input);

  if (!parsed.success) {
    throw new Error(parsed.error.message);
  }

  const descriptor = await requireContentRelationDescriptor(
    parsed.data,
    options?.registry,
  );

  return summarizeContentEntity(descriptor);
}

export async function findContentRecords(
  input: unknown,
  options?: IContentOperationOptions,
) {
  const parsed = ContentFindInputSchema.safeParse(input);

  if (!parsed.success) {
    throw new Error(parsed.error.message);
  }

  const descriptor = await requireContentEntityDescriptor(
    parsed.data.entity,
    options?.registry,
  );
  requireOperation(descriptor, "find");

  return await descriptor.api.find({
    params: buildFindParams(parsed.data),
    options: getMcpSdkOptions(options?.authHeaders ?? {}),
  });
}

export async function countContentRecords(
  input: unknown,
  options?: IContentOperationOptions,
) {
  const parsed = ContentCountInputSchema.safeParse(input);

  if (!parsed.success) {
    throw new Error(parsed.error.message);
  }

  const descriptor = await requireContentEntityDescriptor(
    parsed.data.entity,
    options?.registry,
  );
  requireOperation(descriptor, "count");

  return await descriptor.api.count({
    params: buildCountParams(parsed.data),
    options: getMcpSdkOptions(options?.authHeaders ?? {}),
  });
}

export async function getContentRecordById(
  input: unknown,
  options?: IContentOperationOptions,
) {
  const parsed = ContentGetByIdInputSchema.safeParse(input);

  if (!parsed.success) {
    throw new Error(parsed.error.message);
  }

  const descriptor = await requireContentEntityDescriptor(
    parsed.data.entity,
    options?.registry,
  );
  requireOperation(descriptor, "get");

  const record = await descriptor.api.findById({
    ...(parsed.data.deleted
      ? { params: { deleted: parsed.data.deleted } }
      : {}),
    id: parsed.data.id,
    options: getMcpSdkOptions(options?.authHeaders ?? {}),
  });

  if (!record) {
    throw new Error(
      `Not Found error. ${parsed.data.entity} record ${parsed.data.id} not found`,
    );
  }

  return record;
}

export async function findContentModelRecords(
  input: unknown,
  options?: IContentOperationOptions,
) {
  const parsed = ContentModelFindInputSchema.safeParse(input);

  if (!parsed.success) {
    throw new Error(parsed.error.message);
  }

  await assertContentModelSelector(parsed.data, options);

  const records = await findContentRecords(
    {
      ...parsed.data,
      entity: modelSelectorToEntity(parsed.data),
    },
    options,
  );
  const fields = parsed.data.fields;
  if (!fields || !records) {
    return records;
  }
  return records.map((record) =>
    Object.fromEntries(
      fields
        .filter((key) => Object.hasOwn(record, key))
        .map((key) => [key, record[key]]),
    ),
  );
}

export async function countContentModelRecords(
  input: unknown,
  options?: IContentOperationOptions,
) {
  const parsed = ContentModelCountInputSchema.safeParse(input);

  if (!parsed.success) {
    throw new Error(parsed.error.message);
  }

  await assertContentModelSelector(parsed.data, options);

  return await countContentRecords(
    {
      ...parsed.data,
      entity: modelSelectorToEntity(parsed.data),
    },
    options,
  );
}

export async function getContentModelRecordById(
  input: unknown,
  options?: IContentOperationOptions,
) {
  const parsed = ContentModelGetByIdInputSchema.safeParse(input);

  if (!parsed.success) {
    throw new Error(parsed.error.message);
  }

  await assertContentModelSelector(parsed.data, options);

  return await getContentRecordById(
    {
      ...parsed.data,
      entity: modelSelectorToEntity(parsed.data),
    },
    options,
  );
}

export async function createContentModelRecord(
  input: unknown,
  options?: IContentOperationOptions,
) {
  const parsed = ContentModelCreateInputSchema.safeParse(input);

  if (!parsed.success) {
    throw new Error(parsed.error.message);
  }

  await assertContentModelSelector(parsed.data, options);

  return await createContentRecord(
    {
      ...parsed.data,
      entity: modelSelectorToEntity(parsed.data),
    },
    options,
  );
}

export async function updateContentModelRecord(
  input: unknown,
  options?: IContentOperationOptions,
) {
  const parsed = ContentModelUpdateInputSchema.safeParse(input);

  if (!parsed.success) {
    throw new Error(parsed.error.message);
  }

  await assertContentModelSelector(parsed.data, options);

  return await updateContentRecord(
    {
      ...parsed.data,
      entity: modelSelectorToEntity(parsed.data),
    },
    options,
  );
}

export async function previewDeleteContentModelRecord(
  input: unknown,
  options?: IContentOperationOptions,
) {
  const parsed = ContentModelDeletePreviewInputSchema.safeParse(input);

  if (!parsed.success) {
    throw new Error(parsed.error.message);
  }

  await assertContentModelSelector(parsed.data, options);

  return await previewDeleteContentRecord(
    {
      ...parsed.data,
      entity: modelSelectorToEntity(parsed.data),
    },
    options,
  );
}

export async function applyDeleteContentModelRecord(
  input: unknown,
  options?: IContentOperationOptions,
) {
  const parsed = ContentModelDeleteApplyInputSchema.safeParse(input);

  if (!parsed.success) {
    throw new Error(parsed.error.message);
  }

  await assertContentModelSelector(parsed.data, options);

  return await applyDeleteContentRecord(
    {
      ...parsed.data,
      entity: modelSelectorToEntity(parsed.data),
    },
    options,
  );
}

export async function findContentRelationRecords(
  input: unknown,
  options?: IContentOperationOptions,
) {
  const parsed = ContentRelationFindInputSchema.safeParse(input);

  if (!parsed.success) {
    throw new Error(parsed.error.message);
  }

  await assertContentRelationSelector(parsed.data, options);

  return await findContentRecords(
    {
      ...parsed.data,
      entity: relationSelectorToEntity(parsed.data),
    },
    options,
  );
}

export async function countContentRelationRecords(
  input: unknown,
  options?: IContentOperationOptions,
) {
  const parsed = ContentRelationCountInputSchema.safeParse(input);

  if (!parsed.success) {
    throw new Error(parsed.error.message);
  }

  await assertContentRelationSelector(parsed.data, options);

  return await countContentRecords(
    {
      ...parsed.data,
      entity: relationSelectorToEntity(parsed.data),
    },
    options,
  );
}

export async function getContentRelationRecordById(
  input: unknown,
  options?: IContentOperationOptions,
) {
  const parsed = ContentRelationGetByIdInputSchema.safeParse(input);

  if (!parsed.success) {
    throw new Error(parsed.error.message);
  }

  await assertContentRelationSelector(parsed.data, options);

  return await getContentRecordById(
    {
      ...parsed.data,
      entity: relationSelectorToEntity(parsed.data),
    },
    options,
  );
}

export async function createContentRelationRecord(
  input: unknown,
  options?: IContentOperationOptions,
) {
  const parsed = ContentRelationCreateInputSchema.safeParse(input);

  if (!parsed.success) {
    throw new Error(parsed.error.message);
  }

  await assertContentRelationSelector(parsed.data, options);

  return await createContentRecord(
    {
      ...parsed.data,
      entity: relationSelectorToEntity(parsed.data),
    },
    options,
  );
}

export async function updateContentRelationRecord(
  input: unknown,
  options?: IContentOperationOptions,
) {
  const parsed = ContentRelationUpdateInputSchema.safeParse(input);

  if (!parsed.success) {
    throw new Error(parsed.error.message);
  }

  await assertContentRelationSelector(parsed.data, options);

  return await updateContentRecord(
    {
      ...parsed.data,
      entity: relationSelectorToEntity(parsed.data),
    },
    options,
  );
}

export async function previewDeleteContentRelationRecord(
  input: unknown,
  options?: IContentOperationOptions,
) {
  const parsed = ContentRelationDeletePreviewInputSchema.safeParse(input);

  if (!parsed.success) {
    throw new Error(parsed.error.message);
  }

  await assertContentRelationSelector(parsed.data, options);

  return await previewDeleteContentRecord(
    {
      ...parsed.data,
      entity: relationSelectorToEntity(parsed.data),
    },
    options,
  );
}

export async function applyDeleteContentRelationRecord(
  input: unknown,
  options?: IContentOperationOptions,
) {
  const parsed = ContentRelationDeleteApplyInputSchema.safeParse(input);

  if (!parsed.success) {
    throw new Error(parsed.error.message);
  }

  await assertContentRelationSelector(parsed.data, options);

  return await applyDeleteContentRecord(
    {
      ...parsed.data,
      entity: relationSelectorToEntity(parsed.data),
    },
    options,
  );
}

async function findContextRecords(
  input: IContentFindInput,
  options?: IContentOperationOptions,
) {
  try {
    const records = await findContentRecords(input, options);

    return records ?? [];
  } catch {
    return [];
  }
}

async function getContextRecord(
  input: IContentGetByIdInput,
  options?: IContentOperationOptions,
) {
  try {
    return await getContentRecordById(input, options);
  } catch {
    return;
  }
}

async function buildDeleteRelationContext(
  input: IContentGetByIdInput,
  record: IDeletePreview["record"],
  options?: IContentOperationOptions,
) {
  if (input.entity === "host.page") {
    const pageWidgets = await findContextRecords(
      {
        entity: "host.pages-to-widgets",
        filters: {
          and: [{ column: "pageId", method: "eq", value: input.id }],
        },
        limit: 100,
      },
      options,
    );

    return pageWidgets.length ? { pageWidgets } : undefined;
  }

  if (input.entity === "host.widget") {
    const pageWidgets = await findContextRecords(
      {
        entity: "host.pages-to-widgets",
        filters: {
          and: [{ column: "widgetId", method: "eq", value: input.id }],
        },
        limit: 100,
      },
      options,
    );
    const externalWidgetRelations = await findContextRecords(
      {
        entity: "host.widgets-to-external-widgets",
        filters: {
          and: [{ column: "widgetId", method: "eq", value: input.id }],
        },
        limit: 100,
      },
      options,
    );

    if (!pageWidgets.length && !externalWidgetRelations.length) {
      return;
    }

    return {
      pageWidgets,
      externalWidgetRelations,
    };
  }

  if (input.entity === "host.pages-to-widgets") {
    let page;
    if (typeof record.pageId === "string") {
      page = await getContextRecord(
        { entity: "host.page", id: record.pageId },
        options,
      );
    } else {
      page = undefined;
    }
    let hostWidget;
    if (typeof record.widgetId === "string") {
      hostWidget = await getContextRecord(
        { entity: "host.widget", id: record.widgetId },
        options,
      );
    } else {
      hostWidget = undefined;
    }

    if (!page && !hostWidget) {
      return;
    }

    return {
      page,
      hostWidget,
    };
  }

  if (input.entity === "host.widgets-to-external-widgets") {
    let hostWidget;
    if (typeof record.widgetId === "string") {
      hostWidget = await getContextRecord(
        { entity: "host.widget", id: record.widgetId },
        options,
      );
    } else {
      hostWidget = undefined;
    }
    let externalWidget;
    if (
      record.externalModule === "blog" &&
      typeof record.externalWidgetId === "string"
    ) {
      externalWidget = await getContextRecord(
        { entity: "blog.widget", id: record.externalWidgetId },
        options,
      );
    } else {
      externalWidget = undefined;
    }

    if (!hostWidget && !externalWidget) {
      return;
    }

    return {
      hostWidget,
      externalWidget,
    };
  }

  if (input.entity === "blog.widget") {
    const externalWidgetRelations = await findContextRecords(
      {
        entity: "host.widgets-to-external-widgets",
        filters: {
          and: [
            { column: "externalModule", method: "eq", value: "blog" },
            { column: "externalWidgetId", method: "eq", value: input.id },
          ],
        },
        limit: 100,
      },
      options,
    );
    const widgetIds = Array.from(
      new Set(
        externalWidgetRelations
          .map((relation) => relation.widgetId)
          .filter(
            (widgetId): widgetId is string => typeof widgetId === "string",
          ),
      ),
    );
    const hostWidgets = (
      await Promise.all(
        widgetIds.map((widgetId) =>
          getContextRecord({ entity: "host.widget", id: widgetId }, options),
        ),
      )
    ).filter((hostWidget) => hostWidget !== undefined);
    const pageWidgets = (
      await Promise.all(
        widgetIds.map((widgetId) =>
          findContextRecords(
            {
              entity: "host.pages-to-widgets",
              filters: {
                and: [{ column: "widgetId", method: "eq", value: widgetId }],
              },
              limit: 100,
            },
            options,
          ),
        ),
      )
    ).flat();

    if (
      !externalWidgetRelations.length &&
      !hostWidgets.length &&
      !pageWidgets.length
    ) {
      return;
    }

    return {
      externalWidgetRelations,
      hostWidgets,
      pageWidgets,
    };
  }

  return undefined;
}

export async function createContentRecord(
  input: IContentCreateInput | unknown,
  options?: IContentOperationOptions,
) {
  const parsed = ContentCreateInputSchema.safeParse(input);

  if (!parsed.success) {
    throw new Error(parsed.error.message);
  }

  const descriptor = await requireContentEntityDescriptor(
    parsed.data.entity,
    options?.registry,
  );
  requireOperation(descriptor, "create");
  if (Object.hasOwn(parsed.data.data, "deletedAt")) {
    throw new Error(
      "Validation error. Use delete or restore to change deletedAt",
    );
  }

  if (isFileStorageFileDescriptor(descriptor)) {
    const fileStorageRecord = await createFileStorageFileRecord({
      descriptor,
      input: parsed.data,
      options: getMcpSdkOptions(options?.authHeaders ?? {}),
    });

    if (fileStorageRecord) {
      return fileStorageRecord;
    }
  }

  const data = parseCreateData(descriptor, parsed.data.data);

  if (parsed.data.dryRun) {
    return {
      operation: "create",
      ...publicSelector(descriptor),
      data,
    };
  }

  return await descriptor.api.create({
    data,
    options: getMcpSdkOptions(options?.authHeaders ?? {}),
  });
}

export async function updateContentRecord(
  input: IContentUpdateInput | unknown,
  options?: IContentOperationOptions,
) {
  const parsed = ContentUpdateInputSchema.safeParse(input);

  if (!parsed.success) {
    throw new Error(parsed.error.message);
  }

  const descriptor = await requireContentEntityDescriptor(
    parsed.data.entity,
    options?.registry,
  );
  requireOperation(descriptor, "update");
  if (Object.hasOwn(parsed.data.data, "deletedAt")) {
    throw new Error(
      "Validation error. Use delete or restore to change deletedAt",
    );
  }

  const data = parseUpdateData(descriptor, parsed.data.data);

  if (parsed.data.dryRun) {
    return {
      operation: "update",
      ...publicSelector(descriptor),
      id: parsed.data.id,
      data,
    };
  }

  return await descriptor.api.update({
    id: parsed.data.id,
    data,
    options: getMcpSdkOptions(options?.authHeaders ?? {}),
  });
}

export async function previewDeleteContentRecord(
  input: unknown,
  options?: IContentOperationOptions,
): Promise<IDeletePreview> {
  const parsed = ContentDeletePreviewInputSchema.safeParse(input);

  if (!parsed.success) {
    throw new Error(parsed.error.message);
  }

  const record = await getContentRecordById(parsed.data, options);
  const descriptor = await requireContentEntityDescriptor(
    parsed.data.entity,
    options?.registry,
  );
  requireOperation(descriptor, "delete");
  const relationContext = await buildDeleteRelationContext(
    parsed.data,
    record,
    options,
  );

  return {
    ...publicSelector(descriptor),
    id: parsed.data.id,
    record,
    confirmationToken: confirmationToken(
      "delete",
      descriptor,
      parsed.data.id,
      record,
      options,
    ),
    ...(relationContext ? { relationContext } : {}),
  };
}

export async function applyDeleteContentRecord(
  input: IContentDeleteApplyInput | unknown,
  options?: IContentOperationOptions,
) {
  const parsed = ContentDeleteApplyInputSchema.safeParse(input);

  if (!parsed.success) {
    throw new Error(parsed.error.message);
  }

  const descriptor = await requireContentEntityDescriptor(
    parsed.data.entity,
    options?.registry,
  );
  const record = await getContentRecordById(parsed.data, options);
  const expectedToken = confirmationToken(
    "delete",
    descriptor,
    parsed.data.id,
    record,
    options,
  );

  if (parsed.data.confirmationToken !== expectedToken) {
    throw new Error(
      "Validation error. Delete confirmation token does not match the caller or current record",
    );
  }

  requireOperation(descriptor, "delete");

  return await descriptor.api.delete({
    id: parsed.data.id,
    options: getMcpSdkOptions(options?.authHeaders ?? {}),
  });
}

function lifecycleDescriptor(
  input:
    { module: string; model: string } | { module: string; relation: string },
  options?: IContentOperationOptions,
) {
  return "model" in input
    ? requireContentModelDescriptor(input, options?.registry)
    : requireContentRelationDescriptor(input, options?.registry);
}

export async function restoreContentRecord(
  input: unknown,
  options?: IContentOperationOptions,
) {
  const data = ContentRestoreInputSchema.parse(input);
  const descriptor = await lifecycleDescriptor(data, options);
  requireOperation(descriptor, "restore");
  return descriptor.api.restore({
    id: data.id,
    deletedAt: data.deletedAt,
    options: getMcpSdkOptions(options?.authHeaders ?? {}),
  });
}

export async function previewDestroyContentRecord(
  input: unknown,
  options?: IContentOperationOptions,
) {
  const data = ContentDestroyPreviewInputSchema.parse(input);
  const descriptor = await lifecycleDescriptor(data, options);
  requireOperation(descriptor, "destroy");
  const record = await getContentRecordById(
    { entity: descriptor.key, id: data.id, deleted: "only" },
    options,
  );
  const timestamp = record.deletedAt;
  const date = typeof timestamp === "string" ? new Date(timestamp) : timestamp;
  if (!(date instanceof Date) || !Number.isFinite(date.getTime())) {
    throw new Error("Conflict error. Destroy requires a deleted record");
  }
  return {
    ...publicSelector(descriptor),
    id: data.id,
    record,
    deletedAt: date.toISOString(),
    confirmationToken: confirmationToken(
      "destroy",
      descriptor,
      data.id,
      record,
      options,
    ),
  };
}

export async function applyDestroyContentRecord(
  input: unknown,
  options?: IContentOperationOptions,
) {
  const data = ContentDestroyApplyInputSchema.parse(input);
  const current = await previewDestroyContentRecord(data, options);
  if (
    current.deletedAt !== data.deletedAt ||
    current.confirmationToken !== data.confirmationToken
  ) {
    throw new Error(
      "Conflict error. Destroy confirmation does not match the caller or current deleted record",
    );
  }
  const descriptor = await lifecycleDescriptor(data, options);
  return descriptor.api.destroy({
    id: data.id,
    deletedAt: data.deletedAt,
    confirm: data.confirm,
    options: getMcpSdkOptions(options?.authHeaders ?? {}),
  });
}

export async function updateLocalizedContentField(
  input: ILocalizedFieldUpdateInput | unknown,
  options?: IContentOperationOptions,
) {
  const parsed = LocalizedFieldUpdateInputSchema.safeParse(input);

  if (!parsed.success) {
    throw new Error(parsed.error.message);
  }

  const descriptor = await requireContentEntityDescriptor(
    parsed.data.entity,
    options?.registry,
  );
  requireOperation(descriptor, "update");

  const current = await getContentRecordById(parsed.data, options);
  const data = buildLocalizedFieldPatch({
    descriptor,
    current,
    field: parsed.data.field,
    locale: parsed.data.locale,
    value: parsed.data.value,
  });

  if (parsed.data.dryRun) {
    return {
      operation: "localized-field-update",
      ...publicSelector(descriptor),
      id: parsed.data.id,
      before: current[parsed.data.field],
      after: data[parsed.data.field],
      data,
    };
  }

  const updated = await descriptor.api.update({
    id: parsed.data.id,
    data,
    options: getMcpSdkOptions(options?.authHeaders ?? {}),
  });

  return {
    operation: "localized-field-update",
    ...publicSelector(descriptor),
    id: parsed.data.id,
    before: current[parsed.data.field],
    after: updated?.[parsed.data.field],
    data: updated,
  };
}
