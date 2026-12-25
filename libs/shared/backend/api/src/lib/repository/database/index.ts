import { AsyncLocalStorage } from "node:async_hooks";
import { UUID_VALUE_REGEX } from "@sps/shared-utils";
import {
  activeRecord,
  logicalReferences,
  recordEndpoints,
  recordOwner,
  recordPlacement,
  recordState,
  restorableEndpoint,
} from "./visibility";
import {
  hiddenSourceIds,
  resolveSnapshotId,
  transferRecords,
} from "./transfer";
import { snapshotScope } from "../../seeder/snapshot";
import { readDump } from "../../seeder/read-dump";
import {
  getHttpErrorType,
  isUniqueConstraintError,
  logger,
} from "@sps/backend-utils";
import { getDrizzle } from "@sps/shared-backend-database-config";
import * as methods from "drizzle-orm";
import {
  getTableConfig,
  type PgColumn,
  type PgTable,
  PgTableWithColumns,
} from "drizzle-orm/pg-core";
import { PostgresJsDatabase } from "drizzle-orm/postgres-js";
import fs from "fs/promises";
import { inject, injectable, optional } from "inversify";
import type { IAppAssembly } from "../../app/bootstrap";
import "reflect-metadata";
import { ZodDate, ZodError, ZodNullable, ZodObject, ZodOptional } from "zod";
import {
  IDumpResult,
  ISeedResult,
  type IConfiguration,
} from "../../configuration";
import { DI } from "../../di/constants";
import { queryBuilder } from "../../query-builder";
import { type IFilter } from "../../query-builder/filters";
import { FindServiceProps } from "../../services/interfaces";
import {
  type IRepository,
  type IResourceDescription,
  type IRestoreRecord,
  type IDestroyRecord,
  type IDestroyResult,
} from "../interface";
import {
  registerRecordRoute,
  recordCreationRouteFor,
  recordRouteFor,
  recordAccess,
  beforeRecordDestroy,
  notifyRecordLifecycle,
  recordReadRequired,
  recordReadScope,
  withRecordReadScope,
} from "./record-access";
import {
  consistencyContext,
  trackRepositoryRead,
  withConsistencyTransaction,
} from "./context";

/**
 * Sort directions `find` accepts in `orderBy.and[].method`. The method names
 * the `drizzle-orm` export that is called with the sort column, so no other
 * name may reach that lookup.
 */
export const ALLOWED_ORDER_BY_METHODS = Object.freeze(["asc", "desc"] as const);

export type IAllowedOrderByMethod = (typeof ALLOWED_ORDER_BY_METHODS)[number];

/**
 * A plain column identifier. Unlike a filter column, a sort column takes no
 * json key.
 */
const ORDER_BY_COLUMN_PATTERN = /^[A-Za-z_][A-Za-z0-9_]*$/;

function isDateSchema(value: unknown): boolean {
  if (value instanceof ZodDate) {
    return true;
  }

  if (value instanceof ZodOptional || value instanceof ZodNullable) {
    return isDateSchema(value.unwrap());
  }

  return false;
}

function parseOrderByMethod(method: unknown): IAllowedOrderByMethod {
  if (
    typeof method !== "string" ||
    !ALLOWED_ORDER_BY_METHODS.includes(method as IAllowedOrderByMethod)
  ) {
    throw new Error(`Validation error. Unknown orderBy method '${method}'`);
  }

  return method as IAllowedOrderByMethod;
}

function parseOrderByColumn(column: unknown): string {
  if (typeof column !== "string" || !ORDER_BY_COLUMN_PATTERN.test(column)) {
    throw new Error("Validation error. OrderBy column must be an identifier");
  }

  return column;
}

// Compute the revision in the UPDATE so concurrent writers advance the
// locked value. Snapshots compare milliseconds, even on higher precision columns.
function nextWriteVersion(column: PgColumn) {
  const zoned = "withTimezone" in column && column.withTimezone;
  const now = zoned
    ? methods.sql`statement_timestamp()`
    : methods.sql`statement_timestamp() at time zone 'UTC'`;
  const updatedAt = methods.sql`greatest(
    date_trunc('milliseconds', ${now}),
    date_trunc('milliseconds', ${column}) + interval '1 millisecond'
  )`;
  return {
    updatedAt,
    deletedAt: zoned ? updatedAt : methods.sql`${updatedAt} at time zone 'UTC'`,
  };
}

// Only the parent's destroy hook can remove its exclusive children. Keep
// this capability inside the transaction that locked the deleted parent.
const destroying = new AsyncLocalStorage<{
  table: PgTable;
  id: string;
  database: PostgresJsDatabase<any>;
}>();

@injectable()
export class Database<
  T extends PgTableWithColumns<any>,
> implements IRepository {
  private database: PostgresJsDatabase<any>;
  get db(): PostgresJsDatabase<any> {
    // Explicit owner transaction clones retain precedence over ambient scope.
    return typeof (this.database as any)?.rollback === "function"
      ? this.database
      : consistencyContext.getStore()?.database || this.database;
  }
  set db(value: PostgresJsDatabase<any>) {
    this.database = value;
  }
  Table: T;
  insertSchema: ZodObject<any>;
  selectSchema: ZodObject<any>;
  configuration: ReturnType<IConfiguration["getConfiguration"]>;

  constructor(
    @inject(DI.IConfiguration) configuration: IConfiguration,
    @inject(DI.IAppAssembly) @optional() public appAssembly?: IAppAssembly,
  ) {
    const config = configuration.getConfiguration();

    this.Table = config.repository.Table;

    this.db = getDrizzle({ ...this.Table });
    this.insertSchema = config.repository.insertSchema;
    this.selectSchema = config.repository.selectSchema;
    this.configuration = config;
    if (config.repository.recordRoute)
      registerRecordRoute(config.repository.recordRoute, config.repository);
  }

  describe(): IResourceDescription {
    const columns = methods.getTableColumns(this.Table);
    return {
      table: methods.getTableUniqueName(this.Table),
      columns: Object.keys(columns),
      references: getTableConfig(this.Table).foreignKeys.flatMap((key) => {
        const reference = key.reference();
        const targetColumns = methods.getTableColumns(reference.foreignTable);
        if (reference.columns.length !== 1) return [];
        const column = Object.keys(columns).find(
          (name) => columns[name] === reference.columns[0],
        );
        const targetColumn = Object.keys(targetColumns).find(
          (name) => targetColumns[name] === reference.foreignColumns[0],
        );
        return column && targetColumn
          ? [
              {
                column,
                table: methods.getTableUniqueName(reference.foreignTable),
                targetColumn,
              },
            ]
          : [];
      }),
    };
  }

  /** Server-side route candidates with exact anonymous GET record grants. */
  async publicSlugIds(slug: string, limit: number): Promise<string[]> {
    const config = this.configuration.repository;
    const route = recordRouteFor(config);
    const slugColumn = this.queryColumns.slug;
    if (!route || !slugColumn) {
      throw new Error("Configuration error. Public slug lookup is unavailable");
    }
    if (
      typeof slug !== "string" ||
      !slug ||
      slug.length > 255 ||
      !Number.isSafeInteger(limit) ||
      limit < 0 ||
      limit === Number.MAX_SAFE_INTEGER
    ) {
      throw new Error("Validation error. Invalid public slug lookup");
    }
    return withRecordReadScope(
      route,
      undefined,
      async () => {
        const scope = await recordReadScope(route, this.Table.id);
        if (!scope) {
          throw new Error(
            "Configuration error. Public record scope is unavailable",
          );
        }
        await this.trackRead({
          and: [{ column: "slug", method: "eq", value: slug }],
        });
        const records = await this.db
          .select({ id: this.Table.id })
          .from(this.Table as PgTable)
          .where(
            methods.and(
              recordState(this.Table),
              this.readScope,
              scope,
              methods.eq(slugColumn, slug),
            ),
          )
          .limit(limit + 1)
          .execute();
        if (records.length > limit) {
          throw new Error(
            "Public page content exceeds the route candidate limit",
          );
        }
        return records.map(({ id }) => {
          if (typeof id !== "string" || !UUID_VALUE_REGEX.test(id)) {
            throw new Error(
              "Configuration error. Invalid public route identifier",
            );
          }
          return id;
        });
      },
      true,
      this.appAssembly,
    );
  }

  inTransaction<R>(operation: () => Promise<R>): Promise<R> {
    if (consistencyContext.getStore()?.database) {
      return operation();
    }
    return withConsistencyTransaction(this.db, operation);
  }

  protected async trackRead(
    filters?: Parameters<typeof trackRepositoryRead>[2],
  ) {
    await trackRepositoryRead(this.Table, this.db, filters);
  }

  protected get readScope(): methods.SQL | undefined {
    return undefined;
  }

  protected get writeScope(): methods.SQL | undefined {
    return this.readScope;
  }

  private get queryColumns(): Record<string, PgColumn> {
    const columns = methods.getTableColumns(this.Table);
    if (!this.configuration.repository.sensitive) return columns;
    return Object.fromEntries(
      Object.keys(this.selectSchema.shape).map((field) => [
        field,
        columns[field],
      ]),
    );
  }

  private fail(error: unknown, log = true): never {
    if (this.configuration.repository.sensitive) {
      // Driver causes and bound parameters can contain the entire credential row.
      if (isUniqueConstraintError(error))
        throw Object.assign(
          new Error("Conflict error. Entity already exists"),
          { code: "23505" },
        );
      if (error instanceof ZodError)
        throw new Error("Unprocessable Entity error. Invalid credential data");
      const { category } = getHttpErrorType(error);
      throw new Error(`${category}. Credential record operation failed`);
    }
    if (log) logger.error(error);
    if (error instanceof ZodError)
      throw new Error(JSON.stringify({ zodError: error.issues }));
    throw error;
  }

  /** Search and sorting on detail fields can only match records the reader can open. */
  private collectionReadScope(params?: FindServiceProps["params"]) {
    const config = this.configuration.repository;
    const route = recordRouteFor(config);
    if (!route) {
      return;
    }
    if (recordReadRequired()) {
      return recordReadScope(route, this.Table.id);
    }

    const metadata = new Set(["id", "createdAt", "updatedAt", "slug"]);
    const endpoints = new Set<string>();
    if (config.seed.type === "relation") {
      metadata.add("orderIndex");
      for (const { column } of this.describe().references) {
        endpoints.add(column);
      }
    }

    const order = params?.orderBy?.and;
    if (
      order &&
      (!Array.isArray(order) ||
        order.some((item) => !metadata.has(item?.column)))
    ) {
      return recordReadScope(route, this.Table.id);
    }

    // The filter builder has already validated both groups. Only exact endpoint
    // lookups can include inaccessible links. Prefix searches still require access.
    for (const { column, method, value } of [
      ...(params?.filters?.and ?? []),
      ...(params?.filters?.or ?? []),
    ]) {
      if (metadata.has(column)) {
        continue;
      }
      if (endpoints.has(column)) {
        if (
          method === "eq" &&
          typeof value === "string" &&
          UUID_VALUE_REGEX.test(value)
        ) {
          continue;
        }
        if (method === "inArray" && value && typeof value === "object") {
          const ids = Object.values(value);
          if (
            ids.length &&
            ids.every(
              (id) => typeof id === "string" && UUID_VALUE_REGEX.test(id),
            )
          ) {
            continue;
          }
        }
      }
      return recordReadScope(route, this.Table.id);
    }
    return undefined;
  }

  async find(props?: FindServiceProps): Promise<T["$inferSelect"][]> {
    try {
      const filters = queryBuilder.filters({
        table: this.queryColumns as Partial<T>,
        queryFunctions: methods,
        filters: props?.params?.filters,
        orColumns: (
          this.configuration.repository.outputSchema ?? this.selectSchema
        ).shape,
      });

      const config = this.configuration.repository;
      const defaultModelOrder =
        config.recordRoute !== undefined &&
        config.seed.type === "model" &&
        !props?.params?.orderBy?.and;
      const order = defaultModelOrder
        ? [methods.asc(this.Table.id)]
        : this.prepareOrderBy(props?.params?.orderBy);
      const scope = await this.collectionReadScope(props?.params);
      await this.trackRead(props?.params?.filters);

      const records = await this.db
        .select(this.queryColumns)
        .from(this.Table as PgTable)
        .where(
          methods.and(
            recordState(this.Table, props?.params?.deleted),
            this.readScope,
            scope,
            ...(filters || []),
          ),
        )
        .limit(Number(props?.params?.limit) as number)
        .offset(Number(props?.params?.offset) as number)
        .orderBy(...order)
        .execute();

      const sanitizedRecords = records.map((record) => {
        const sanitizedRecord = this.selectSchema.parse(record);
        return sanitizedRecord;
      });

      return sanitizedRecords;
    } catch (error: any) {
      this.fail(error);
    }
  }

  async count(props?: FindServiceProps): Promise<number> {
    try {
      const filters = queryBuilder.filters({
        table: this.queryColumns as Partial<T>,
        queryFunctions: methods,
        filters: props?.params?.filters,
        orColumns: (
          this.configuration.repository.outputSchema ?? this.selectSchema
        ).shape,
      });
      const scope = await this.collectionReadScope(props?.params);
      await this.trackRead(props?.params?.filters);

      const [record] = await this.db
        .select({ count: methods.count() })
        .from(this.Table as PgTable)
        .where(
          methods.and(
            recordState(this.Table, props?.params?.deleted),
            this.readScope,
            scope,
            ...(filters || []),
          ),
        )
        .execute();

      return Number(record?.count ?? 0);
    } catch (error: any) {
      this.fail(error);
    }
  }

  async findByField(field: string, value: any, deleted?: "only"): Promise<any> {
    try {
      if (!Object.hasOwn(this.queryColumns, field)) {
        throw new Error("Validation error. Unknown query field");
      }
      // Unknown static paths may reach GET /:uuid. Do not send an invalid
      // identifier to PostgreSQL or change the contract of text primary keys.
      if (
        field === "id" &&
        this.Table[field]?.columnType === "PgUUID" &&
        typeof value === "string" &&
        !UUID_VALUE_REGEX.test(value)
      ) {
        return [];
      }
      await this.trackRead({
        and: [{ column: field, method: "eq", value }],
      });
      if (!this.Table[field]) {
        throw new Error(
          `Validation error. Field ${field} does not exist on table ${this.Table}`,
        );
      }

      const records = await this.db
        .select(this.queryColumns)
        .from(this.Table as PgTable)
        .where(
          methods.and(
            recordState(this.Table, deleted),
            this.readScope,
            deleted
              ? await recordReadScope(
                  recordRouteFor(this.configuration.repository),
                  this.Table.id,
                )
              : undefined,
            methods.eq(this.Table[field], value),
          ),
        )
        .execute();

      const sanitizedRecords = records.map((record) => {
        const sanitizedRecord = this.selectSchema.parse(record);
        return sanitizedRecord;
      });

      return sanitizedRecords;
    } catch (error: any) {
      this.fail(error);
    }
  }

  async findFirstByField(
    field: string,
    value: any,
    deleted?: "only",
  ): Promise<any> {
    try {
      const [record] = await this.findByField(field, value, deleted);

      return record;
    } catch (error: any) {
      this.fail(error);
    }
  }

  async insert(data: any): Promise<T["$inferSelect"]> {
    return this.insertRecord(data, false);
  }

  /** Opt-in seed inserts retain a snapshot's identity and use the normal record access lifecycle. */
  protected insertSeedRecord(
    data: T["$inferInsert"],
  ): Promise<T["$inferSelect"]> {
    if (typeof data.id !== "string" || !UUID_VALUE_REGEX.test(data.id)) {
      throw new Error("Validation error. Seed record must have a valid ID");
    }
    return this.insertRecord(data, true);
  }

  private async insertRecord(
    data: any,
    preserveId: boolean,
  ): Promise<T["$inferSelect"]> {
    const route = recordCreationRouteFor(this.configuration?.repository);
    if (!route && !this.Table.deletedAt) {
      return this.insertRow(data, preserveId);
    }
    return this.inTransaction(async () => {
      await this.lockEndpoints(data);
      const row = await this.insertRow(data, preserveId);
      if (route) {
        await recordAccess(this.appAssembly).create(route, row);
      }
      return row;
    });
  }

  private async insertRow(
    data: any,
    preserveId: boolean,
  ): Promise<T["$inferSelect"]> {
    try {
      const shape = this.insertSchema.shape;

      data = { ...data };
      delete data.deletedAt;
      if (!preserveId) {
        delete data.id;
      }

      Object.entries(shape).forEach(([key, value]) => {
        if (isDateSchema(value) && typeof data[key] === "string") {
          data[key] = new Date(data[key]);
        }

        if (
          [
            "expiresAt",
            "date",
            "datetime",
            "sendAfter",
            "updatedAt",
            "createdAt",
          ].includes(key) &&
          typeof data[key] === "string"
        ) {
          data[key] = new Date(data[key]);
        }
      });

      const plainData: T["$inferInsert"] = this.insertSchema.parse(data);

      const [record] = await this.db
        .insert(this.Table)
        .values(plainData)
        .returning(this.queryColumns)
        .execute();

      const sanitizedRecord = this.selectSchema.parse(record);

      return sanitizedRecord;
    } catch (error: any) {
      this.fail(error, false);
    }
  }

  /** For aggregate replacements that already hold the owner's lock and grants. */
  static async hideOwnedRows(
    db: PostgresJsDatabase<any>,
    table: PgTable,
    ownership: methods.SQL,
  ) {
    const { id, deletedAt, updatedAt } = methods.getTableColumns(table);
    if (!id || !deletedAt || !updatedAt) {
      throw new Error("Configuration error. Missing lifecycle columns");
    }
    const where = methods.and(methods.isNull(deletedAt), ownership);
    // Take the same lock as deleteFirstByField before changing visibility.
    const rows = await db
      .select({ id })
      .from(table)
      .where(where)
      .orderBy(id)
      .for("update");
    if (!rows.length) return;
    await db
      .update(table)
      .set(nextWriteVersion(updatedAt))
      .where(
        methods.and(
          where,
          methods.inArray(
            id,
            rows.map((row) => row.id),
          ),
        ),
      );
  }

  async delete({ id }: { id: string }) {
    return this.deleteFirstByField("id", id);
  }

  protected async beforeLifecycleChange(
    _action: "delete" | "restore" | "destroy",
    _record: T["$inferSelect"],
  ): Promise<void> {}

  protected async beforeSnapshotChange(
    action: "delete" | "restore",
    record: T["$inferSelect"],
  ) {
    await this.beforeLifecycleChange(action, record);
  }

  private nextVersion(row: Record<string, unknown>) {
    return new Date(
      Math.max(
        Date.now(),
        row.updatedAt instanceof Date ? row.updatedAt.getTime() + 1 : 0,
      ),
    );
  }

  private async notifyLifecycle(
    action: "delete" | "restore" | "destroy",
    row: Record<string, any>,
  ) {
    const route = recordRouteFor(this.configuration.repository);
    if (route) {
      await notifyRecordLifecycle(this.appAssembly, action, route, row);
    }
  }

  async deleteFirstByField(field: string, value: any): Promise<any> {
    if (!this.Table.deletedAt || !Object.hasOwn(this.queryColumns, field)) {
      throw new Error("Validation error. Unknown deletion field");
    }
    return this.inTransaction(async () => {
      const where = methods.and(
        this.readScope,
        this.writeScope,
        recordState(this.Table),
        methods.eq(this.Table[field], value),
      );
      const [row] = await this.db
        .select()
        .from(this.Table as PgTable)
        .where(where)
        .limit(1)
        .for("update");
      if (!row) {
        return undefined;
      }
      await this.beforeLifecycleChange("delete", row as T["$inferSelect"]);
      const at = this.nextVersion(row);
      const [saved] = await this.db
        .update(this.Table)
        .set({
          deletedAt: at,
          ...(this.Table.updatedAt ? { updatedAt: at } : {}),
        } as Partial<T["$inferInsert"]>)
        .where(methods.and(where, methods.eq(this.Table.id, row.id)))
        .returning(this.queryColumns);
      if (!saved) {
        throw new Error("Conflict error. Record changed during deletion");
      }
      await this.notifyLifecycle("delete", saved);
      return this.selectSchema.parse(saved);
    });
  }

  private async lockedDeletedRecord(input: IRestoreRecord) {
    if (
      !this.Table.deletedAt ||
      !Number.isFinite(Date.parse(input.deletedAt))
    ) {
      throw new Error(
        "Validation error. Expected the original deletion timestamp",
      );
    }
    const route = recordRouteFor(this.configuration.repository);
    const where = methods.and(
      methods.eq(this.Table.id, input.id),
      this.readScope,
      await recordReadScope(route, this.Table.id),
    );
    const [row] = await this.db
      .select()
      .from(this.Table as PgTable)
      .where(where)
      .for("update");
    if (!row) {
      throw new Error("Not Found error. Record not found");
    }
    const writable = this.writeScope;
    if (
      writable &&
      !(
        await this.db
          .select({ id: this.Table.id })
          .from(this.Table as PgTable)
          .where(methods.and(where, writable))
      ).length
    ) {
      throw new Error("Conflict error. Record is protected");
    }
    if (
      !(row.deletedAt instanceof Date) ||
      row.deletedAt.getTime() !== Date.parse(input.deletedAt)
    ) {
      throw new Error("Conflict error. Reload the deleted record");
    }
    return {
      row: row as T["$inferSelect"],
      where: methods.and(
        where,
        writable,
        methods.eq(this.Table.deletedAt, row.deletedAt),
      ),
    };
  }

  async restore(input: IRestoreRecord): Promise<any> {
    try {
      return await this.inTransaction(async () => {
        const { row, where } = await this.lockedDeletedRecord(input);
        await this.lockEndpoints(row, true);
        await this.beforeLifecycleChange("restore", row);
        const [saved] = await this.db
          .update(this.Table)
          .set({
            deletedAt: null,
            ...(this.Table.updatedAt
              ? { updatedAt: this.nextVersion(row) }
              : {}),
          } as Partial<T["$inferInsert"]>)
          .where(where)
          .returning(this.queryColumns);
        if (!saved) {
          throw new Error("Conflict error. Restore could not be completed");
        }
        await this.notifyLifecycle("restore", saved);
        return this.selectSchema.parse(saved);
      });
    } catch (error) {
      if (isUniqueConstraintError(error)) {
        throw new Error(
          "Conflict error. An active record already uses that key",
        );
      }
      throw error;
    }
  }

  async destroy(input: IDestroyRecord): Promise<IDestroyResult> {
    if (input.confirm !== true) {
      throw new Error("Validation error. Confirm permanent removal");
    }
    // A domain hook can still reject the purge after cascades have run.
    // Roll back the whole operation even if the caller handles that error.
    return withConsistencyTransaction(this.db, async () => {
      const { row, where } = await this.lockedDeletedRecord(input);
      await this.destroyLocked(row, where);
      return { id: input.id, destroyed: true };
    });
  }

  protected requireDestroying(id: string) {
    const parent = destroying.getStore();
    if (
      parent?.table !== this.Table ||
      parent.id !== id ||
      parent.database !== this.db
    ) {
      throw new Error("Conflict error. The owner is not being destroyed");
    }
  }

  /** Internal service operation, unavailable through public CRUD. */
  async destroyOwned(id: string, validate?: (row: T["$inferSelect"]) => void) {
    const parent = destroying.getStore();
    const link = recordOwner(this.Table);
    if (
      !parent ||
      parent.database !== this.db ||
      link?.owner !== parent.table
    ) {
      throw new Error("Conflict error. The owner is not being destroyed");
    }
    await this.trackRead({ and: [{ column: "id", method: "eq", value: id }] });
    const where = methods.and(methods.eq(this.Table.id, id), this.writeScope);
    const [row] = await this.db
      .select()
      .from(this.Table as PgTable)
      .where(where)
      .for("update");
    if (!row) {
      throw new Error(
        "Conflict error. The owned record is missing or protected",
      );
    }
    // A hidden second placement can still be restored. Check after the
    // child lock, which conflicts with an attachment's FOR KEY SHARE.
    await trackRepositoryRead(link.placement, this.db);
    const links = await this.db
      .select({ ownerId: link.ownerId })
      .from(link.placement)
      .where(methods.eq(link.childId, id));
    if (!links.length || links.some(({ ownerId }) => ownerId !== parent.id)) {
      throw new Error(
        "Conflict error. The owner does not have exclusive use of this record",
      );
    }
    const child = row as T["$inferSelect"];
    validate?.(child);
    await this.destroyLocked(child, where);
  }

  private async destroyLocked(
    row: T["$inferSelect"],
    where: methods.SQL | undefined,
  ) {
    for (const { table, column, discriminator } of logicalReferences(
      this.Table,
    )) {
      const [link] = await this.db
        .select({ id: column })
        .from(table)
        .where(
          methods.and(
            methods.eq(column, row.id),
            discriminator &&
              methods.eq(discriminator.column, discriminator.value),
          ),
        )
        .limit(1);
      if (link) {
        throw new Error(
          "Conflict error. Remove dependent links before permanently removing this record",
        );
      }
    }
    await this.protectLastPlacement(row);
    await this.beforeLifecycleChange("destroy", row);
    const route = recordRouteFor(this.configuration.repository);
    if (route) {
      await destroying.run(
        { table: this.Table, id: row.id, database: this.db },
        () => beforeRecordDestroy(this.appAssembly, route, row),
      );
    }
    const deleted = await this.deleteRow(where);
    if (!deleted) {
      throw new Error("Conflict error. Record changed during removal");
    }
    await this.notifyLifecycle("destroy", row);
  }

  /** For the owning retention job only. There is no REST or CRUD service route. */
  async purgeForMaintenance(id: string): Promise<void> {
    await this.inTransaction(async () => {
      await this.deleteRow(methods.eq(this.Table.id, id));
    });
  }

  private async protectLastPlacement(row: T["$inferSelect"]) {
    const link = recordPlacement(this.Table);
    if (!link) {
      return;
    }
    const columns = methods.getTableColumns(this.Table);
    const key = Object.keys(columns).find(
      (name) => columns[name] === link.childId,
    );
    if (!key || !row[key]) {
      throw new Error("Configuration error. Missing placement endpoint");
    }
    const childId = row[key];
    const { id } = methods.getTableColumns(link.child);
    await trackRepositoryRead(link.child, this.db, {
      and: [{ column: "id", method: "eq", value: childId }],
    });
    // Serialize competing removals on the child, then read the surviving
    // links in a fresh statement, including links to hidden owners.
    await this.db
      .select({ id })
      .from(link.child)
      .where(methods.eq(id, childId))
      .for("update");
    await this.trackRead({
      and: [{ column: key, method: "eq", value: childId }],
    });
    const [other] = await this.db
      .select({ id: this.Table.id })
      .from(this.Table as PgTable)
      .where(
        methods.and(
          methods.eq(link.childId, childId),
          methods.ne(this.Table.id, row.id),
        ),
      )
      .limit(1);
    if (!other) {
      throw new Error(
        "Conflict error. Restore the last placement or remove its contents first",
      );
    }
  }

  private async deleteRow(where: methods.SQL | undefined) {
    if (!where) {
      throw new Error("Validation error. Missing deletion condition");
    }
    const [record] = await this.db
      .delete(this.Table)
      .where(where)
      .returning({ id: this.Table.id });
    const route = recordRouteFor(this.configuration.repository);
    if (record?.id && route) {
      await recordAccess(this.appAssembly).remove(route + "/" + record.id);
    }
    return record;
  }

  /** Lifecycle transitions take FOR UPDATE. KEY SHARE conflicts with those
   * transitions and still allows payment work holding FOR NO KEY UPDATE. */
  protected async lockEndpoints(data: Record<string, any>, restoring = false) {
    const columns = methods.getTableColumns(this.Table);
    for (const { column, target, table, discriminator } of recordEndpoints(
      this.Table,
    )) {
      if (discriminator && data[discriminator.key] !== discriminator.value)
        continue;
      const key = Object.keys(columns).find((name) => columns[name] === column);
      if (!key || data[key] == null) {
        continue;
      }
      const [row] = await this.db
        .select({ id: target })
        .from(table)
        .where(
          methods.and(
            methods.eq(target, data[key]),
            restoring
              ? restorableEndpoint(table, this.Table)
              : activeRecord(table),
          ),
        )
        .for("key share");
      if (!row) {
        throw new Error("Conflict error. The linked record is unavailable");
      }
    }
  }

  private runLinkedWrite<R>(write: () => Promise<R>): Promise<R> {
    return this.Table.deletedAt && recordEndpoints(this.Table).length
      ? this.inTransaction(write)
      : write();
  }

  async updateFirstByField(field: string, value: any, data: any): Promise<any> {
    try {
      if (!this.Table[field]) {
        throw new Error(
          `Validation error. Field ${field} does not exist on table ${this.Table}`,
        );
      }

      return await this.runLinkedWrite(async () => {
        const [record] = await this.findByField(field, value);
        if (!record) {
          return undefined;
        }

        const plainData = this.parseUpdate(data);
        if (this.Table.deletedAt) {
          await this.lockEndpoints({ ...record, ...plainData });
        }

        const [result] = await this.db
          .update(this.Table)
          .set(plainData)
          .where(
            methods.and(
              recordState(this.Table),
              this.writeScope,
              methods.eq(this.Table[field], record[field]),
            ),
          )
          .returning(this.queryColumns)
          .execute();

        const sanitizedRecord = this.selectSchema.parse(result);

        return sanitizedRecord;
      });
    } catch (error: any) {
      this.fail(error);
    }
  }

  /**
   * Single-use write: the predicate is part of the `update ... where`, so the
   * row is claimed by the write itself instead of by a read that precedes it.
   * Two concurrent callers can therefore never both observe the row as
   * unclaimed. `undefined` means no row matched, which is how a caller learns
   * it lost the race or the row was already consumed.
   *
   * `data` is a patch, not a full row, so it is parsed against the partial
   * insert schema.
   */
  async consumeFirstByField(
    field: string,
    value: any,
    data: any,
    predicate?: { and: IFilter[] },
  ): Promise<any> {
    try {
      if (!this.Table[field]) {
        throw new Error(
          `Validation error. Field ${field} does not exist on table ${this.Table}`,
        );
      }

      return await this.runLinkedWrite(async () => {
        const predicates = queryBuilder.filters({
          table: this.Table as T,
          queryFunctions: methods,
          filters: predicate,
        });

        const plainData = this.parseUpdate(data);
        if (this.Table.deletedAt) {
          await this.lockEndpoints(plainData);
        }

        const [result] = await this.db
          .update(this.Table)
          .set(plainData)
          .where(
            methods.and(
              recordState(this.Table),
              this.writeScope,
              methods.eq(this.Table[field], value),
              ...(predicates || []),
            ),
          )
          .returning(this.queryColumns)
          .execute();

        if (!result) {
          return undefined;
        }

        const sanitizedRecord = this.selectSchema.parse(result);

        return sanitizedRecord;
      });
    } catch (error: any) {
      this.fail(error);
    }
  }

  /**
   * The sort `find` applies. Every item of `orderBy.and` needs an allowed
   * direction and a column of this table, and all items apply in order. An id tie-breaker keeps pagination stable.
   */
  protected prepareOrderBy(
    orderBy?: NonNullable<FindServiceProps["params"]>["orderBy"],
  ): methods.SQL[] {
    if (!orderBy?.and) {
      const order: methods.SQL[] = [];
      if ("orderIndex" in this.Table) {
        order.push(methods.asc(this.Table.orderIndex));
      }
      if ("id" in this.Table) {
        order.push(methods.asc(this.Table.id));
      }
      return order;
    }

    if (!Array.isArray(orderBy.and)) {
      throw new Error("Validation error. 'orderBy.and' must be an array");
    }

    if (
      !orderBy.and.length ||
      !orderBy.and.every((item) => item?.column && item?.method)
    ) {
      throw new Error(
        "Validation error. You need to pass an orderBy array with 'column' and 'method' for each item",
      );
    }

    const order = orderBy.and.map((item) => {
      const method = parseOrderByMethod(item.method);
      const column = parseOrderByColumn(item.column);
      const tableColumn = this.queryColumns[column];

      // The table object also carries functions, such as `enableRLS` and its
      // prototype members, which a truthiness check would take for columns.
      if (!methods.is(tableColumn, methods.Column)) {
        throw new Error(`Validation error. Unknown column '${column}'`);
      }

      return methods[method](tableColumn);
    });

    if (
      "id" in this.Table &&
      !orderBy.and.some(({ column }) => column === "id")
    ) {
      order.push(methods.asc(this.Table.id));
    }
    return order;
  }

  private parseUpdate(data: Partial<T["$inferInsert"]>) {
    const supplied = this.prepareWritableData({ ...data });
    delete supplied.deletedAt;
    const parsed: Partial<T["$inferInsert"]> = this.insertSchema
      .partial()
      .parse(supplied);
    // Zod 4 applies insert defaults even inside optional fields.
    for (const key of Object.keys(parsed)) {
      if (!Object.hasOwn(supplied, key) || supplied[key] === undefined) {
        delete parsed[key];
      }
    }
    // The CRUD action strips client revisions. Public seed carries its own
    // source timestamp, and verified snapshots write their version directly.
    if (this.Table.updatedAt && !data.updatedAt) {
      return {
        ...parsed,
        updatedAt: nextWriteVersion(this.Table.updatedAt).updatedAt,
      };
    }
    return parsed;
  }

  protected prepareWritableData(data: any) {
    const shape = this.insertSchema.shape;

    Object.entries(shape).forEach(([key, schema]) => {
      if (isDateSchema(schema) && typeof data[key] === "string") {
        data[key] = new Date(data[key]);
      }

      if (
        [
          "expiresAt",
          "date",
          "datetime",
          "sendAfter",
          "createdAt",
          "updatedAt",
        ].includes(key) &&
        typeof data[key] === "string"
      ) {
        data[key] = new Date(data[key]);
      }
    });

    if (!data.updatedAt) {
      data.updatedAt = new Date();
    }

    return data;
  }

  protected async prepareSnapshotRecord(
    data: Record<string, any>,
    _seeds: ISeedResult[],
  ) {
    return data;
  }

  protected async snapshotRows(rows: Record<string, any>[]) {
    return rows;
  }

  protected async validateSnapshot(_seeds: ISeedResult[]): Promise<void> {}

  protected async snapshotLocalId(table: PgTable, sourceId: string) {
    return resolveSnapshotId(this.db, table, sourceId);
  }

  private reportTransferFlags() {
    const { dump, seed } = this.configuration.repository;
    if (snapshotScope.getStore() && dump.active !== seed.active) {
      logger.warn({
        event: "snapshot.flags.differ",
        resource: this.snapshotKey,
        dump: dump.active,
        seed: seed.active,
      });
    }
  }

  private get snapshotKey() {
    const { module, type, name } = this.configuration.repository.seed;
    return [module, type, name].join(".");
  }

  protected selectDumpRecords(records: T["$inferSelect"][]) {
    return Promise.resolve(records);
  }

  async dump(): Promise<IDumpResult> {
    const result: IDumpResult = {
      module: this.configuration.repository.seed.module,
      name: this.configuration.repository.seed.name,
      type: this.configuration.repository.seed.type as "model" | "relation",
      dumps: [],
    };

    this.reportTransferFlags();
    if (!this.configuration.repository.dump.active) {
      return result;
    }

    const scope = snapshotScope.getStore();
    if (scope?.mode === "dump") {
      if (scope.records.has(this.snapshotKey)) {
        throw new Error("Duplicate dump configuration for " + this.snapshotKey);
      }
      const rows = await this.db
        .select()
        .from(this.Table as PgTable)
        .orderBy(this.Table.id);
      scope.records.set(this.snapshotKey, await this.snapshotRows(rows));
      if (!scope.publicProjection) {
        return result;
      }
    }
    const { include, directory } = this.configuration.repository.dump;
    const route = this.configuration.repository.recordRoute;
    const records = route
      ? await withRecordReadScope(
          route,
          undefined,
          () => this.find(),
          true,
          this.appAssembly,
        )
      : await this.find();
    const entities = await this.selectDumpRecords(
      include ? records.filter(include) : records,
    );

    if (scope?.mode === "dump") {
      scope.publicFiles.set(
        directory,
        entities.map((row) => {
          const { deletedAt, ...record } = row;
          return record;
        }),
      );
      result.dumps = entities;
      return result;
    }
    await fs.mkdir(directory, { recursive: true });
    const seedFiles = await fs.readdir(directory);

    const sanitizedFiles = seedFiles.filter((file) => file.endsWith(".json"));

    for (const sanitizedFile of sanitizedFiles) {
      await fs.unlink(`${directory}/${sanitizedFile}`);
    }

    for (const entity of entities) {
      const fileContent = JSON.stringify(entity, null, 2);

      await fs.writeFile(`${directory}/${entity.id}.json`, fileContent);
    }

    result.dumps = entities;

    return result;
  }

  async seed(
    props?: { seeds: ISeedResult[] },
    writes = {
      insert: (data: T["$inferInsert"]) => this.insert(data),
      update: (id: string, data: T["$inferInsert"]) =>
        this.updateFirstByField("id", id, data),
    },
  ): Promise<ISeedResult> {
    const result: ISeedResult = {
      module: this.configuration.repository.seed.module,
      name: this.configuration.repository.seed.name,
      type: this.configuration.repository.seed.type as "model" | "relation",
      seeds: [],
    };

    this.reportTransferFlags();
    if (!this.configuration.repository.seed.active) {
      return result;
    }

    const scope = snapshotScope.getStore();
    if (scope?.mode === "seed") {
      const rows = scope.records.get(this.snapshotKey);
      if (!rows) {
        throw new Error(
          "Missing enabled entity in snapshot: " + this.snapshotKey,
        );
      }
      result.seeds = await transferRecords({
        db: this.db,
        table: this.Table,
        config: this.configuration.repository,
        rows,
        seeds: props?.seeds ?? [],
        before: (action, row) =>
          this.beforeSnapshotChange(action, row as T["$inferSelect"]),
        prepare: (row, seeds) => this.prepareSnapshotRecord(row, seeds),
      });
      scope.applied.push(result);
      scope.validate.push((seeds) => this.validateSnapshot(seeds));
      return result;
    }

    console.log(
      "Seeding. Module:",
      this.configuration.repository.seed.module,
      "Name:",
      this.configuration.repository.seed.name,
    );

    const directory = this.configuration.repository.dump.directory;

    const dumpEntities = await readDump<T["$inferSelect"]>(directory);
    const dbEntities = await this.find();
    // Public JSON predates lifecycle metadata. A stale public export must not
    // recreate or modify an existing tombstone or a hidden relation.
    const unavailable = this.Table.deletedAt
      ? await this.db
          .select(this.queryColumns)
          .from(this.Table as PgTable)
          .where(methods.not(activeRecord(this.Table)))
      : [];

    const hiddenIds = await hiddenSourceIds(this.db, this.Table, unavailable);
    const insertedEntities: ISeedResult["seeds"] = [];

    for (const dumpEntity of dumpEntities) {
      if (this.configuration.repository.seed.include?.(dumpEntity) === false) {
        continue;
      }
      const transformers = this.configuration.repository.seed.transformers;

      let transformedEntity: T["$inferInsert"] = { ...dumpEntity };

      if (transformers) {
        for (const transformer of transformers) {
          const { field, transform } = transformer;

          if (!props?.seeds) {
            throw new Error("You need to pass seeds to compare");
          }

          const transformedValue = transform({
            seeds: props.seeds,
            entity: {
              dump: dumpEntity,
            },
          });

          if (transformedValue) {
            transformedEntity = {
              ...transformedEntity,
              [field]: transformedValue,
            };
          }
        }
      }

      const filledFilters = this.configuration.repository.seed.filters?.map(
        (filter) => {
          return {
            column: filter.column,
            method: filter.method,
            value: filter.value({
              seeds: props?.seeds || [],
              entity: {
                dump: dumpEntity,
                db: dbEntities,
              },
            }),
          };
        },
      );

      const hidden = unavailable.find(
        (row) =>
          row.id === dumpEntity.id ||
          row.id === hiddenIds.get(dumpEntity.id) ||
          (filledFilters?.length &&
            filledFilters.every(
              (f) =>
                f.method === "eq" &&
                f.value != null &&
                row[f.column] === f.value,
            )),
      );
      if (hidden) {
        insertedEntities.push({ new: hidden, old: hidden, dump: dumpEntity });
        continue;
      }
      if (filledFilters && filledFilters.every((f) => f.value)) {
        const filteredEntities = await this.find({
          params: {
            filters: {
              and: filledFilters,
            },
          },
        });

        if (filteredEntities.length) {
          for (const filteredEntity of filteredEntities) {
            if (
              filteredEntity.updatedAt &&
              new Date(filteredEntity.updatedAt) >
                new Date(transformedEntity.updatedAt)
            ) {
              const seedResult = {
                new: filteredEntity,
                old: filteredEntity,
                dump: dumpEntity,
              };

              insertedEntities.push(seedResult);

              continue;
            }

            delete transformedEntity.id;

            const updatedEntity = await writes.update(
              filteredEntity.id,
              transformedEntity,
            );

            const seedResult = {
              new: updatedEntity,
              old: filteredEntity,
              dump: dumpEntity,
            };

            insertedEntities.push(seedResult);
          }
        } else {
          const insertedEntity = await writes.insert(transformedEntity);
          const seedResult = {
            new: insertedEntity,
            dump: dumpEntity,
          };
          insertedEntities.push(seedResult);
        }
      } else {
        const insertedEntity = await writes.insert(transformedEntity);
        const seedResult = {
          new: insertedEntity,
          dump: dumpEntity,
        };
        insertedEntities.push(seedResult);
      }
    }

    result.seeds = insertedEntities;

    return result;
  }
}
