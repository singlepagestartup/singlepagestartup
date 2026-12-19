import { UUID_VALUE_REGEX } from "@sps/shared-utils";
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
import { type IRepository, type IResourceDescription } from "../interface";
import {
  registerRecordRoute,
  recordCreationRouteFor,
  recordRouteFor,
  recordAccess,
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
      registerRecordRoute(config.repository.recordRoute);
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
            methods.and(this.readScope, scope, methods.eq(slugColumn, slug)),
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
        .where(methods.and(this.readScope, scope, ...(filters || [])))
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
        .where(methods.and(this.readScope, scope, ...(filters || [])))
        .execute();

      return Number(record?.count ?? 0);
    } catch (error: any) {
      this.fail(error);
    }
  }

  async findByField(field: string, value: any): Promise<any> {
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
          methods.and(this.readScope, methods.eq(this.Table[field], value)),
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

  async findFirstByField(field: string, value: any): Promise<any> {
    try {
      const [record] = await this.findByField(field, value);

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
    if (!route) return this.insertRow(data, preserveId);
    return this.inTransaction(async () => {
      const row = await this.insertRow(data, preserveId);
      await recordAccess(this.appAssembly).create(route, row);
      return row;
    });
  }

  private async insertRow(
    data: any,
    preserveId: boolean,
  ): Promise<T["$inferSelect"]> {
    try {
      const shape = this.insertSchema.shape;

      if (!preserveId) delete data.id;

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

  async deleteFirstByField(field: string, value: any): Promise<any> {
    const route = recordRouteFor(this.configuration?.repository);
    if (!route) {
      return this.deleteRow(field, value);
    }
    return this.inTransaction(async () => {
      const row = await this.deleteRow(field, value);
      if (row?.id) {
        await recordAccess(this.appAssembly).remove(`${route}/${row.id}`);
      }
      return row;
    });
  }

  private async deleteRow(field: string, value: any): Promise<any> {
    try {
      if (!this.Table[field]) {
        throw new Error(
          `Validation error. Field ${field} does not exist on table ${this.Table}`,
        );
      }

      const [record] = await this.findByField(field, value);

      if (record) {
        const [result] = await this.db
          .delete(this.Table)
          .where(
            methods.and(
              this.writeScope,
              methods.eq(this.Table[field], record[field]),
            ),
          )
          .returning(this.queryColumns)
          .execute();

        if (result) {
          const sanitizedRecord = this.selectSchema.parse(result);

          return sanitizedRecord;
        }
      }
    } catch (error: any) {
      this.fail(error);
    }
  }

  async updateFirstByField(field: string, value: any, data: any): Promise<any> {
    try {
      if (!this.Table[field]) {
        throw new Error(
          `Validation error. Field ${field} does not exist on table ${this.Table}`,
        );
      }

      const [record] = await this.findByField(field, value);
      if (!record) {
        return undefined;
      }

      const plainData = this.parseUpdate(data);

      const [result] = await this.db
        .update(this.Table)
        .set(plainData)
        .where(
          methods.and(
            this.writeScope,
            methods.eq(this.Table[field], record[field]),
          ),
        )
        .returning(this.queryColumns)
        .execute();

      const sanitizedRecord = this.selectSchema.parse(result);

      return sanitizedRecord;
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

      const predicates = queryBuilder.filters({
        table: this.Table as T,
        queryFunctions: methods,
        filters: predicate,
      });

      const plainData = this.parseUpdate(data);

      const [result] = await this.db
        .update(this.Table)
        .set(plainData)
        .where(
          methods.and(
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

  private parseUpdate(
    data: Partial<T["$inferInsert"]>,
  ): Partial<T["$inferInsert"]> {
    const supplied = this.prepareWritableData({ ...data });
    const parsed: Partial<T["$inferInsert"]> = this.insertSchema
      .partial()
      .parse(supplied);
    // Zod 4 applies insert defaults even inside optional fields.
    for (const key of Object.keys(parsed)) {
      if (!Object.hasOwn(supplied, key) || supplied[key] === undefined) {
        delete parsed[key];
      }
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

    if (!this.configuration.repository.dump.active) {
      return result;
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

    if (!this.configuration.repository.seed.active) {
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

      /**
       * For temporary purposes, old projects doesn't have slug in widgets, that throws error
       * Slug will be required for widgets and website-builder models
       */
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
