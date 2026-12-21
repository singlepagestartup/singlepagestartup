/**
 * BDD Suite: Database.
 *
 * Given: suite fixtures and test doubles are prepared for deterministic behavior.
 * When: a scenario action from this suite is executed.
 * Then: assertions verify expected observable behavior and contracts.
 */

import { Container } from "inversify";
import {
  Configuration,
  IConfiguration,
  ISeedResult,
} from "../../configuration";
import { DI } from "../../di/constants";
import { Database } from ".";
import { IRepository } from "../interface";
import fs from "fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  PgDialect,
  uuid,
  integer,
  pgTable,
  text,
  timestamp,
} from "drizzle-orm/pg-core";
import { z } from "zod";
import { eq } from "drizzle-orm";
import type { Context } from "hono";
import {
  configureRecordAccess,
  withRecordReadScope,
  type IRecordAccess,
} from "./record-access";
import { consistencyContext, type IConsistencyReadContext } from "./context";

it("returns no rows for an invalid UUID path before querying PostgreSQL", async () => {
  const Table = pgTable("uuid_only", { id: uuid("id").primaryKey() });
  const repository = {
    Table,
    queryColumns: { id: Table.id },
    trackRead: jest.fn(),
  };
  await expect(
    Database.prototype.findByField.call(
      repository as any,
      "id",
      "unknown-operation",
    ),
  ).resolves.toEqual([]);
  expect(repository.trackRead).not.toHaveBeenCalled();
});

const CountTestTable = pgTable("count_test", {
  id: text("id"),
  status: text("status"),
  orderIndex: integer("order_index"),
});

const SortTestTable = pgTable("sort_test", {
  id: text("id"),
  status: text("status"),
  orderIndex: integer("order_index"),
});

const UnorderedTestTable = pgTable("unordered_test", {
  id: text("id"),
  status: text("status"),
});

const VariantTestTable = pgTable("variant_test", {
  id: text("id"),
  variant: text("variant").notNull().default("default"),
});

const dialect = new PgDialect();

const ConsumeTestTable = pgTable("consume_test", {
  id: text("id"),
  consumedAt: timestamp("consumed_at"),
});

const baseConfiguration: IConfiguration["repository"] = {
  type: "database",
  Table: {} as any,
  selectSchema: {} as any,
  insertSchema: {} as any,
  dump: {
    active: true,
    directory: "test",
    type: "json",
  },
  seed: {
    active: true,
    module: "website-builder",
    name: "widget",
    type: "model",
  },
};

describe("Database", () => {
  describe("managed collections", () => {
    const route = "/api/blog/test-links";
    const leftId = "63d47841-d099-4bfc-b461-4b90a9ac40f2";
    const rightId = "ab415cac-5c45-46e6-8606-0943a215a943";
    const readable = "dbc4d954-0b2a-4f4a-9b25-2f1e5dce66ef";
    const endpoint = pgTable("target", { id: uuid("id").primaryKey() });
    const Table = pgTable("records", {
      id: uuid("id").primaryKey(),
      slug: text("slug"),
      orderIndex: integer("order_index"),
      leftId: uuid("left_id").references(() => endpoint.id),
      rightId: uuid("right_id").references(() => endpoint.id),
      title: text("title"),
    });

    function setup(type: "model" | "relation" = "relation") {
      const readVisibility: IRecordAccess["visibility"] =
        async () => (_route, id) =>
          eq(id, readable);
      const visibility = jest.fn(readVisibility);
      configureRecordAccess({
        create: jest.fn(),
        remove: jest.fn(),
        visibility,
      });
      const repository = new Database(
        new Configuration({
          repository: {
            ...baseConfiguration,
            recordRoute: route,
            Table,
            selectSchema: z.object({
              id: z.string(),
              slug: z.string().optional(),
              leftId: z.string(),
              rightId: z.string(),
              title: z.string(),
            }),
            seed: { ...baseConfiguration.seed, type },
          },
        }),
      );
      const chain = {
        select: jest.fn().mockReturnThis(),
        from: jest.fn().mockReturnThis(),
        where: jest.fn().mockReturnThis(),
        limit: jest.fn().mockReturnThis(),
        offset: jest.fn().mockReturnThis(),
        orderBy: jest.fn().mockReturnThis(),
        execute: jest.fn().mockResolvedValue([]),
      };
      repository.db = chain as any;
      const queryParams = () =>
        chain.where.mock.calls.map(([where]) =>
          where ? dialect.sqlToQuery(where).params : [],
        );
      return { repository, chain, queryParams, visibility };
    }

    it("selects only bounded matching IDs under the required public record and model scopes", async () => {
      const { repository, chain, queryParams, visibility } = setup("model");
      Object.defineProperty(repository, "readScope", {
        value: eq(Table.title, "scope"),
      });
      chain.execute.mockResolvedValueOnce([{ id: readable }]);
      await expect(repository.publicSlugIds("example", 2)).resolves.toEqual([
        readable,
      ]);
      expect(visibility).toHaveBeenCalledWith(undefined, route);
      expect(chain.select).toHaveBeenCalledWith({ id: Table.id });
      expect(queryParams()).toEqual([["scope", readable, "example"]]);
      expect(chain.limit).toHaveBeenCalledWith(3);

      chain.execute.mockResolvedValueOnce([{ id: readable }, { id: leftId }]);
      await expect(repository.publicSlugIds("example", 1)).rejects.toThrow(
        "route candidate limit",
      );

      chain.select.mockClear();
      visibility.mockResolvedValueOnce(() => undefined);
      await expect(repository.publicSlugIds("example", 2)).rejects.toThrow(
        "Public record scope is unavailable",
      );
      expect(chain.select).not.toHaveBeenCalled();
    });

    it("keeps the empty FK scope but skips detail grants only for tagged lists and counts", async () => {
      const { repository, visibility, queryParams } = setup();
      const params = {
        filters: {
          and: [{ column: "leftId", method: "eq" as const, value: leftId }],
        },
      };
      const read = async (count: boolean, tagged: boolean, hidden = false) => {
        const context: IConsistencyReadContext = {
          complete: true,
          isCovered: async () => true,
          dependencies: new Map(),
          resources: new Set(),
          queryTag: tagged ? "sps:q:" + "a".repeat(64) : undefined,
        };
        const c = { req: { path: route + (count ? "/count" : "") } } as Context;
        await consistencyContext.run(context, () =>
          withRecordReadScope(route, c, async () => {
            const query = hidden
              ? {
                  ...params,
                  orderBy: {
                    and: [{ column: "title", method: "asc" as const }],
                  },
                }
              : params;
            if (count) await repository.count({ params: query });
            else await repository.find({ params: query });
          }),
        );
        expect([...context.dependencies.keys()]).toContainEqual(
          expect.stringContaining("|left_id|"),
        );
        return context.publicMetadata;
      };
      expect(await read(false, true)).toBe(true);
      expect(await read(true, false)).toBe(true);
      expect(visibility).not.toHaveBeenCalled();
      expect(await read(false, false)).toBeUndefined();
      expect(visibility).toHaveBeenCalledTimes(1);
      expect(await read(false, true, true)).toBeUndefined();
      expect(await read(true, true, true)).toBeUndefined();
      expect(visibility).toHaveBeenCalledTimes(3);
      expect(queryParams()).toEqual([
        [leftId],
        [leftId],
        [leftId],
        [readable, leftId],
        [readable, leftId],
      ]);
    });

    it("allows exact lookups by either endpoint and keeps stable order for metadata", async () => {
      const { repository, queryParams, chain } = setup();
      await withRecordReadScope(route, {} as Context, async () => {
        await repository.find({
          params: {
            filters: {
              and: [
                { column: "leftId", method: "eq", value: leftId },
                { column: "rightId", method: "inArray", value: [rightId] },
              ],
            },
          },
        });
        await repository.count({
          params: {
            filters: {
              and: [],
              or: [
                { column: "leftId", method: "eq", value: leftId },
                { column: "rightId", method: "eq", value: leftId },
              ],
            },
          },
        });
      });
      expect(queryParams()).toEqual([
        [leftId, rightId],
        [leftId, leftId],
      ]);
      expect(
        chain.orderBy.mock.calls[0].map((x) => dialect.sqlToQuery(x).sql),
      ).toEqual(['"records"."order_index" asc', '"records"."id" asc']);
    });

    it("applies detail visibility in SQL before paging, counting, hidden sorting and partial endpoint search", async () => {
      const { repository, queryParams, chain } = setup();
      const params = {
        filters: {
          and: [
            { column: "title->>ru", method: "ilike" as const, value: "text" },
          ],
        },
        limit: 3,
        offset: 2,
      };
      await withRecordReadScope(route, {} as Context, async () => {
        await repository.find({ params });
        await repository.count({ params });
        await repository.find({
          params: { orderBy: { and: [{ column: "title", method: "asc" }] } },
        });
        await repository.count({
          params: {
            filters: {
              and: [],
              or: [{ column: "title", method: "eq", value: leftId }],
            },
          },
        });
        await repository.find({
          params: {
            filters: {
              and: [{ column: "rightId", method: "like", value: "ab4" }],
            },
          },
        });
      });
      expect(chain.limit).toHaveBeenCalledWith(3);
      expect(chain.offset).toHaveBeenCalledWith(2);
      expect(queryParams()).toEqual([
        [readable, "ru", "%text%"],
        [readable, "ru", "%text%"],
        [readable],
        [readable, leftId],
        [readable, "%ab4%"],
      ]);
      await repository.find({ params });
      expect(queryParams().at(-1)).not.toContain(readable);
    });

    it("keeps implicit model order public and enforces a guest dump even without filters", async () => {
      const { repository, queryParams, chain } = setup("model");
      await withRecordReadScope(route, {} as Context, () => repository.find());
      await withRecordReadScope(route, undefined, () => repository.find());
      expect(queryParams()).toEqual([[], [readable]]);
      expect(
        chain.orderBy.mock.calls[0].map((x) => dialect.sqlToQuery(x).sql),
      ).toEqual(['"records"."id" asc']);
    });
  });

  describe("find", () => {
    function createFindRepository(Table: any = SortTestTable) {
      const configuration = new Configuration({
        repository: {
          ...baseConfiguration,
          Table,
        },
      });
      const container = new Container();
      container
        .bind<IConfiguration>(DI.IConfiguration)
        .toConstantValue(configuration);
      container.bind<IRepository>(DI.IRepository).to(Database);

      const repository = container.get<IRepository>(DI.IRepository);
      const execute = jest.fn().mockResolvedValue([]);
      const orderBy = jest.fn().mockReturnValue({ execute });
      const offset = jest.fn().mockReturnValue({ orderBy });
      const limit = jest.fn().mockReturnValue({ offset });
      const where = jest.fn().mockReturnValue({ limit });
      const from = jest.fn().mockReturnValue({ where });
      const select = jest.fn().mockReturnValue({ from });

      (repository as any).db = { select };

      return { repository, select, where, orderBy };
    }

    function renderedOrder(orderBy: jest.Mock) {
      return orderBy.mock.calls[0].map(
        (expression: any) => dialect.sqlToQuery(expression).sql,
      );
    }

    it("keeps ordinary collection reads independent of the presentation variant", async () => {
      const regular = createFindRepository(VariantTestTable);
      await regular.repository.find();
      expect(regular.where).toHaveBeenCalledWith(undefined);
    });

    /**
     * BDD Scenario: a sort in an allowed direction.
     *
     * Given: a repository over a table with an orderIndex column.
     * When: find is called with a sort on that column in an allowed direction.
     * Then: the query is ordered by the column in that direction.
     */
    it.each(["asc", "desc"] as const)(
      "orders the query by the column in the %s direction",
      async (method) => {
        const { repository, orderBy } = createFindRepository();

        await repository.find({
          params: { orderBy: { and: [{ column: "orderIndex", method }] } },
        });

        expect(renderedOrder(orderBy)).toEqual([
          `"sort_test"."order_index" ${method}`,
          '"sort_test"."id" asc',
        ]);
      },
    );

    /**
     * BDD Scenario: a sort method outside the allow-list.
     *
     * Given: a sort whose method names another drizzle-orm export, an object
     * prototype member or an upper-case direction.
     * When: find is called with it.
     * Then: it refuses with a validation error before any query is built.
     */
    it.each(["sql", "count", "constructor", "ASC"])(
      "refuses the sort method '%s'",
      async (method) => {
        const { repository, select } = createFindRepository();

        await expect(
          repository.find({
            params: {
              orderBy: {
                and: [{ column: "orderIndex", method: method as any }],
              },
            },
          }),
        ).rejects.toThrow(
          `Validation error. Unknown orderBy method '${method}'`,
        );
        expect(select).not.toHaveBeenCalled();
      },
    );

    /**
     * BDD Scenario: a sort column the table does not have.
     *
     * Given: a sort whose column is absent from the table, an object prototype
     * member or a function the drizzle table carries.
     * When: find is called with it.
     * Then: it refuses with a validation error naming the column.
     */
    it.each(["missing", "constructor", "enableRLS"])(
      "refuses the sort column '%s'",
      async (column) => {
        const { repository, select } = createFindRepository();

        await expect(
          repository.find({
            params: { orderBy: { and: [{ column, method: "asc" }] } },
          }),
        ).rejects.toThrow(`Validation error. Unknown column '${column}'`);
        expect(select).not.toHaveBeenCalled();
      },
    );

    /**
     * BDD Scenario: a sort column that is not an identifier.
     *
     * Given: a sort column carrying a direction or a json key.
     * When: find is called with it.
     * Then: it refuses with a validation error.
     */
    it.each(["orderIndex desc", "status->>en"])(
      "refuses the sort column '%s' that is not an identifier",
      async (column) => {
        const { repository } = createFindRepository();

        await expect(
          repository.find({
            params: { orderBy: { and: [{ column, method: "asc" }] } },
          }),
        ).rejects.toThrow(
          "Validation error. OrderBy column must be an identifier",
        );
      },
    );

    /**
     * BDD Scenario: several sort items.
     *
     * Given: a sort with two items.
     * When: find is called with both valid, then with an invalid second item.
     * Then: both items order the query, and an invalid second item refuses the request.
     */
    it("applies every valid item before the id tie-breaker", async () => {
      const valid = createFindRepository();

      await valid.repository.find({
        params: {
          orderBy: {
            and: [
              { column: "orderIndex", method: "desc" },
              { column: "status", method: "asc" },
            ],
          },
        },
      });

      expect(renderedOrder(valid.orderBy)).toEqual([
        '"sort_test"."order_index" desc',
        '"sort_test"."status" asc',
        '"sort_test"."id" asc',
      ]);

      const invalid = createFindRepository();

      await expect(
        invalid.repository.find({
          params: {
            orderBy: {
              and: [
                { column: "orderIndex", method: "desc" },
                { column: "status", method: "sql" as any },
              ],
            },
          },
        }),
      ).rejects.toThrow("Validation error. Unknown orderBy method 'sql'");
      expect(invalid.select).not.toHaveBeenCalled();
    });

    /**
     * BDD Scenario: a malformed sort group.
     *
     * Given: a sort group that is a string, an empty array or an item without a method.
     * When: find is called with it.
     * Then: it refuses with a validation error instead of a TypeError.
     */
    it("refuses a sort group that is not a list of complete items", async () => {
      const { repository } = createFindRepository();

      await expect(
        repository.find({ params: { orderBy: { and: "orderIndex" as any } } }),
      ).rejects.toThrow("Validation error. 'orderBy.and' must be an array");
      await expect(
        repository.find({ params: { orderBy: { and: [] } } }),
      ).rejects.toThrow(
        "Validation error. You need to pass an orderBy array with 'column' and 'method' for each item",
      );
      await expect(
        repository.find({
          params: { orderBy: { and: [{ column: "orderIndex" } as any] } },
        }),
      ).rejects.toThrow(
        "Validation error. You need to pass an orderBy array with 'column' and 'method' for each item",
      );
    });

    /**
     * BDD Scenario: no sort requested.
     *
     * Given: one table with an orderIndex column and one without.
     * When: find is called without a sort.
     * Then: both use a stable id order and the first sorts by orderIndex first.
     */
    it("reads by orderIndex when no sort is requested", async () => {
      const ordered = createFindRepository(SortTestTable);
      const unordered = createFindRepository(UnorderedTestTable);

      await ordered.repository.find();
      await unordered.repository.find({ params: { limit: 10 } });

      expect(renderedOrder(ordered.orderBy)).toEqual([
        '"sort_test"."order_index" asc',
        '"sort_test"."id" asc',
      ]);
      expect(renderedOrder(unordered.orderBy)).toEqual([
        '"unordered_test"."id" asc',
      ]);
    });
  });

  describe("count", () => {
    /**
     * BDD Scenario: unfiltered repository count.
     *
     * Given: a database repository with a mocked aggregate query chain.
     * When: count is requested without filters.
     * Then: the repository returns the numeric aggregate and does not require pagination or sorting.
     */
    it("returns numeric aggregate for unfiltered count", async () => {
      const configuration = new Configuration({
        repository: {
          ...baseConfiguration,
          Table: CountTestTable,
        },
      });
      const container = new Container();
      container
        .bind<IConfiguration>(DI.IConfiguration)
        .toConstantValue(configuration);
      container.bind<IRepository>(DI.IRepository).to(Database);

      const repository = container.get<IRepository>(DI.IRepository);
      const execute = jest.fn().mockResolvedValue([{ count: "7" }]);
      const where = jest.fn().mockReturnValue({ execute });
      const from = jest.fn().mockReturnValue({ where });
      const select = jest.fn().mockReturnValue({ from });

      (repository as any).db = { select };

      const result = await repository.count({
        params: {
          limit: 1,
          offset: 2,
          orderBy: {
            and: [
              {
                column: "orderIndex",
                method: "desc",
              },
            ],
          },
        },
      });

      expect(result).toBe(7);
      expect(select).toHaveBeenCalledWith({ count: expect.anything() });
      expect(from).toHaveBeenCalledWith(CountTestTable);
      expect(where).toHaveBeenCalledWith(undefined);
      expect(execute).toHaveBeenCalledTimes(1);
    });

    /**
     * BDD Scenario: filtered repository count.
     *
     * Given: a database repository with shared filter params.
     * When: count is requested with filters.and.
     * Then: the repository applies the shared predicate builder and returns the filtered aggregate.
     */
    it("applies filters.and when counting records", async () => {
      const configuration = new Configuration({
        repository: {
          ...baseConfiguration,
          Table: CountTestTable,
        },
      });
      const container = new Container();
      container
        .bind<IConfiguration>(DI.IConfiguration)
        .toConstantValue(configuration);
      container.bind<IRepository>(DI.IRepository).to(Database);

      const repository = container.get<IRepository>(DI.IRepository);
      const execute = jest.fn().mockResolvedValue([{ count: 3 }]);
      const where = jest.fn().mockReturnValue({ execute });
      const from = jest.fn().mockReturnValue({ where });
      const select = jest.fn().mockReturnValue({ from });

      (repository as any).db = { select };

      const result = await repository.count({
        params: {
          filters: {
            and: [
              {
                column: "status",
                method: "eq",
                value: "active",
              },
            ],
          },
          limit: 1,
          offset: 2,
        },
      });

      expect(result).toBe(3);
      expect(where).toHaveBeenCalledWith(expect.anything());
      expect(execute).toHaveBeenCalledTimes(1);
    });
  });

  describe("insert", () => {
    /**
     * BDD Scenario: nullable timestamp fields arrive from JSON clients.
     *
     * Given: a repository insert schema has a nullable optional date field.
     * When: insert receives that date as an ISO string from a JSON request.
     * Then: the database layer coerces the value before zod parsing.
     */
    it("coerces nullable optional date strings before insert parsing", async () => {
      const configuration = new Configuration({
        repository: {
          ...baseConfiguration,
          insertSchema: z.object({
            id: z.string().optional(),
            finishedAt: z.date().nullable().optional(),
          }),
          selectSchema: z.object({
            id: z.string(),
            finishedAt: z.date().nullable().optional(),
          }),
        },
      });
      const container = new Container();
      container
        .bind<IConfiguration>(DI.IConfiguration)
        .toConstantValue(configuration);
      container.bind<IRepository>(DI.IRepository).to(Database);

      const repository = container.get<IRepository>(DI.IRepository);
      const insertedRows: any[] = [];

      (repository as any).db = {
        insert: () => ({
          values: (data: any) => {
            insertedRows.push(data);

            return {
              returning: () => ({
                execute: async () => [{ ...data, id: "run-1" }],
              }),
            };
          },
        }),
      };

      const result = await repository.insert({
        id: "client-id",
        finishedAt: "2026-05-20T00:00:00.000Z",
      });

      expect(insertedRows[0]).not.toHaveProperty("id");
      expect(insertedRows[0].finishedAt).toBeInstanceOf(Date);
      expect(result.finishedAt).toBeInstanceOf(Date);
    });
  });

  describe("updateFirstByField", () => {
    function createUpdateRepository(requiredForeignKey = false) {
      const record = {
        id: "row-1",
        variant: "card",
        title: { en: "Original", ru: "Исходное название" },
        metadata: { seo: { keywords: { ru: ["статья"] } } },
        ownerId: "owner-1",
      };
      const configuration = new Configuration({
        repository: {
          ...baseConfiguration,
          Table: ConsumeTestTable,
          insertSchema: z.object({
            variant: z.string().optional(),
            title: z.record(z.string(), z.string()).default({}),
            metadata: z.record(z.string(), z.unknown()).default({}),
            ownerId: requiredForeignKey ? z.string() : z.string().optional(),
            updatedAt: z.date().optional(),
          }),
          selectSchema: z.object({}).passthrough(),
        },
      });
      const repository = new Database(configuration);
      jest.spyOn(repository, "findByField").mockResolvedValue([record]);
      const set = jest.fn();
      const execute = jest.fn(async () => [
        { ...record, ...set.mock.calls[0][0] },
      ]);
      const returning = jest.fn(() => ({ execute }));
      const where = jest.fn(() => ({ returning }));
      set.mockReturnValue({ where });
      repository.db = { update: jest.fn(() => ({ set })) } as any;
      return { repository, record, set, execute };
    }

    it("changes publication state without applying insert defaults to omitted fields", async () => {
      const { repository, record, set } = createUpdateRepository();
      const saved = await repository.updateFirstByField("id", record.id, {
        variant: "hidden",
      });

      expect(saved).toEqual({
        ...record,
        variant: "hidden",
        updatedAt: expect.any(Date),
      });
      expect(set).toHaveBeenCalledWith({
        variant: "hidden",
        updatedAt: expect.any(Date),
      });
    });

    it("does not require an unchanged relation key in a partial update", async () => {
      const { repository, record } = createUpdateRepository(true);
      await expect(
        repository.updateFirstByField("id", record.id, { variant: "hidden" }),
      ).resolves.toMatchObject({
        ownerId: record.ownerId,
        title: record.title,
      });
    });

    it("allows an explicit empty localized field without clearing neighboring JSON", async () => {
      const { repository, record } = createUpdateRepository();
      await expect(
        repository.updateFirstByField("id", record.id, { title: {} }),
      ).resolves.toMatchObject({ title: {}, metadata: record.metadata });
    });
  });

  describe("consumeFirstByField", () => {
    function createConsumeRepository() {
      const configuration = new Configuration({
        repository: {
          ...baseConfiguration,
          Table: ConsumeTestTable,
          insertSchema: z.object({
            id: z.string().optional(),
            consumedAt: z.date().nullable().optional(),
          }),
          selectSchema: z.object({
            id: z.string(),
            consumedAt: z.date().nullable().optional(),
          }),
        },
      });
      const container = new Container();
      container
        .bind<IConfiguration>(DI.IConfiguration)
        .toConstantValue(configuration);
      container.bind<IRepository>(DI.IRepository).to(Database);

      const repository = container.get<IRepository>(DI.IRepository);
      const execute = jest.fn();
      const returning = jest.fn().mockReturnValue({ execute });
      const where = jest.fn().mockReturnValue({ returning });
      const set = jest.fn().mockReturnValue({ where });
      const update = jest.fn().mockReturnValue({ set });
      const select = jest.fn();

      (repository as any).db = { update, select };

      return { repository, execute, where, set, update, select };
    }

    const notConsumedYet = {
      and: [
        {
          column: "consumedAt",
          method: "isNull" as const,
          value: undefined,
        },
      ],
    };

    /**
     * BDD Scenario: conditional consume returns nothing when the predicate no longer holds.
     *
     * Given: a row whose consumedAt is already set.
     * When: consumeFirstByField runs with a "not yet consumed" predicate.
     * Then: no row is returned and the stored row is unchanged.
     */
    it("returns nothing when the predicate no longer holds", async () => {
      const { repository, execute, update } = createConsumeRepository();

      execute.mockResolvedValue([]);

      const result = await repository.consumeFirstByField(
        "id",
        "row-1",
        { consumedAt: new Date() },
        notConsumedYet,
      );

      expect(result).toBeUndefined();
      expect(update).toHaveBeenCalledTimes(1);
    });

    /**
     * BDD Scenario: the claim is one write, not a read followed by a write.
     *
     * Given: a repository row and a predicate that still holds.
     * When: consumeFirstByField claims it.
     * Then: the row comes back, the predicate travelled with the update, and no
     * select preceded it.
     */
    it("claims the row in a single conditional write", async () => {
      const { repository, execute, where, set, select } =
        createConsumeRepository();

      execute.mockResolvedValue([{ id: "row-1", consumedAt: new Date() }]);

      const result = await repository.consumeFirstByField(
        "id",
        "row-1",
        { consumedAt: new Date() },
        notConsumedYet,
      );

      expect(result?.id).toBe("row-1");
      expect(select).not.toHaveBeenCalled();
      expect(where).toHaveBeenCalledWith(expect.anything());
      expect(set).toHaveBeenCalledWith(
        expect.objectContaining({ consumedAt: expect.any(Date) }),
      );
    });

    /**
     * BDD Scenario: a patch rather than a whole row.
     *
     * Given: the caller passes only the fields it wants changed.
     * When: consumeFirstByField parses them.
     * Then: the partial insert schema accepts the patch and stamps updatedAt.
     */
    it("accepts a partial patch and coerces its date strings", async () => {
      const { repository, execute, set } = createConsumeRepository();

      execute.mockResolvedValue([{ id: "row-1", consumedAt: new Date() }]);

      await repository.consumeFirstByField(
        "id",
        "row-1",
        { consumedAt: "2026-05-20T00:00:00.000Z" },
        notConsumedYet,
      );

      expect(set).toHaveBeenCalledWith(
        expect.objectContaining({ consumedAt: expect.any(Date) }),
      );
    });

    /**
     * BDD Scenario: a field the table does not have.
     *
     * Given: the caller names a column that is not on the table.
     * When: consumeFirstByField runs.
     * Then: it refuses before issuing any write.
     */
    it("refuses a field the table does not have", async () => {
      const { repository, update } = createConsumeRepository();

      await expect(
        repository.consumeFirstByField("missing", "row-1", {}, notConsumedYet),
      ).rejects.toThrow("Field missing does not exist");
      expect(update).not.toHaveBeenCalled();
    });
  });

  describe("dump", () => {
    it("writes a new module's first snapshot when its data directory does not exist", async () => {
      const root = await fs.mkdtemp(join(tmpdir(), "sps-dump-"));
      try {
        const directory = join(root, "new-module", "data");
        const configuration = new Configuration({
          repository: {
            ...baseConfiguration,
            dump: { ...baseConfiguration.dump, directory },
          },
        });
        const container = new Container();
        container
          .bind<IConfiguration>(DI.IConfiguration)
          .toConstantValue(configuration);
        container.bind<IRepository>(DI.IRepository).to(Database);
        const repository = container.get<IRepository>(DI.IRepository);
        repository.find = jest.fn().mockResolvedValue([{ id: "new-record" }]);
        await repository.dump();
        expect(
          JSON.parse(
            await fs.readFile(join(directory, "new-record.json"), "utf8"),
          ),
        ).toEqual({ id: "new-record" });
      } finally {
        await fs.rm(root, { recursive: true, force: true });
      }
    });

    it("should create files in config.repository.directory", async () => {
      const configuration = new Configuration({
        repository: baseConfiguration,
      });
      const container = new Container();
      container
        .bind<IConfiguration>(DI.IConfiguration)
        .toConstantValue(configuration);
      container.bind<IRepository>(DI.IRepository).to(Database);

      const repository = container.get<IRepository>(DI.IRepository);

      const spys = [
        jest.spyOn(fs, "mkdir").mockResolvedValueOnce(undefined),
        jest.spyOn(fs, "readdir").mockResolvedValueOnce(["1.json"] as any),
        jest.spyOn(fs, "unlink").mockResolvedValueOnce(undefined as any),
        jest.spyOn(fs, "writeFile").mockResolvedValueOnce(undefined as any),
      ];

      const repositoryEntity = {
        id: 2,
      };

      repository.find = jest.fn().mockReturnValueOnce([repositoryEntity]);

      const dumpResult = await repository.dump();

      expect(fs.unlink).toHaveBeenCalledWith("test/1.json");
      expect(fs.writeFile).toHaveBeenCalledWith(
        "test/2.json",
        JSON.stringify(repositoryEntity, null, 2),
      );
      expect(dumpResult).toEqual({
        dumps: [repositoryEntity],
        module: "website-builder",
        name: "widget",
        type: "model",
      });
      spys.forEach((spy) => spy.mockClear());
    });
    it("should not create files in config.repository.directory if passed seed=false", async () => {
      const configuration = new Configuration({
        repository: {
          ...baseConfiguration,
          dump: {
            ...baseConfiguration.dump,
            active: false,
          },
        },
      });

      const container = new Container();
      container
        .bind<IConfiguration>(DI.IConfiguration)
        .toConstantValue(configuration);
      container.bind<IRepository>(DI.IRepository).to(Database);

      const repository = container.get<IRepository>(DI.IRepository);

      const spys = [
        jest.spyOn(fs, "mkdir").mockResolvedValueOnce(undefined),
        jest.spyOn(fs, "readdir").mockResolvedValueOnce(["1.json"] as any),
        jest.spyOn(fs, "unlink").mockResolvedValueOnce(undefined as any),
        jest.spyOn(fs, "writeFile").mockResolvedValueOnce(undefined as any),
      ];

      const repositoryEntity = {
        id: 2,
      };

      repository.find = jest.fn().mockReturnValueOnce([repositoryEntity]);

      const dumpResult = await repository.dump();

      expect(fs.unlink).not.toHaveBeenCalled();
      expect(fs.mkdir).not.toHaveBeenCalled();
      expect(fs.writeFile).not.toHaveBeenCalled();
      expect(dumpResult).toEqual({
        dumps: [],
        module: "website-builder",
        name: "widget",
        type: "model",
      });
      spys.forEach((spy) => spy.mockClear());
    });
  });

  describe("seed", () => {
    /**
     * BDD Scenario: inactive runtime repositories are excluded from seeding.
     *
     * Given: a repository whose seed configuration is inactive.
     * When: the generic seed operation is invoked.
     * Then: it neither reads snapshot files nor announces an active seed operation.
     */
    it("should not create entities from files in config.repository.directory if passed active=false", async () => {
      const configuration = new Configuration({
        repository: {
          ...baseConfiguration,
          seed: {
            ...baseConfiguration.seed,
            active: false,
          },
        },
      });

      const container = new Container();
      container
        .bind<IConfiguration>(DI.IConfiguration)
        .toConstantValue(configuration);
      container.bind<IRepository>(DI.IRepository).to(Database);

      const repository = container.get<IRepository>(DI.IRepository);

      const spys = [
        jest.spyOn(console, "log").mockImplementation(() => undefined),
        jest.spyOn(fs, "readdir"),
        jest.spyOn(fs, "readFile"),
        jest.spyOn(repository, "find").mockResolvedValueOnce([]),
        jest.spyOn(repository, "find").mockResolvedValueOnce([]),
        jest.spyOn(repository, "insert"),
        jest.spyOn(repository, "deleteFirstByField"),
      ];

      const expectedResult = {
        module: "website-builder",
        name: "widget",
        type: "model",
        seeds: [],
      };

      const seedResult = await repository.seed();
      expect(seedResult).toEqual(expectedResult);
      expect(fs.readdir).not.toHaveBeenCalled();
      expect(fs.readFile).not.toHaveBeenCalled();
      expect(console.log).not.toHaveBeenCalled();

      spys.forEach((spy) => spy.mockRestore());
    });

    it("seeding model should create entities from files in config.repository.directory", async () => {
      const configuration = new Configuration({
        repository: {
          ...baseConfiguration,
        },
      });
      const container = new Container();
      container
        .bind<IConfiguration>(DI.IConfiguration)
        .toConstantValue(configuration);
      container.bind<IRepository>(DI.IRepository).to(Database);

      const repository = container.get<IRepository>(DI.IRepository);

      const dumpEntity = { id: 2 };

      const spys = [
        jest.spyOn(fs, "readdir").mockResolvedValueOnce(["2.json"] as any),
        jest
          .spyOn(fs, "readFile")
          .mockResolvedValueOnce(JSON.stringify(dumpEntity)),
        jest.spyOn(repository, "find").mockResolvedValueOnce([]),
        jest.spyOn(repository, "find").mockResolvedValueOnce([]),
        jest.spyOn(repository, "insert").mockResolvedValueOnce(dumpEntity),
        jest
          .spyOn(repository, "deleteFirstByField")
          .mockResolvedValueOnce(undefined),
      ];

      const expectedResult = {
        module: "website-builder",
        name: "widget",
        type: "model",
        seeds: [
          {
            new: dumpEntity,
            dump: dumpEntity,
          },
        ],
      };

      const seedResult = await repository.seed();
      expect(seedResult).toEqual(expectedResult);

      spys.forEach((spy) => spy.mockClear());
    });

    it("seeding model should updates db entities with data from files in config.repository.directory", async () => {
      const dumpEntity = { id: 2, title: "Like in database entity" };
      const databaseEntity = { id: 1, title: "Like in database entity" };

      const configuration = new Configuration({
        repository: {
          ...baseConfiguration,
          seed: {
            ...baseConfiguration.seed,
            filters: [
              {
                column: "title",
                method: "eq",
                value: (data) => {
                  return data.entity.dump.title;
                },
              },
            ],
          },
        },
      });
      const container = new Container();
      container
        .bind<IConfiguration>(DI.IConfiguration)
        .toConstantValue(configuration);
      container.bind<IRepository>(DI.IRepository).to(Database);

      const repository = container.get<IRepository>(DI.IRepository);

      const spys = [
        jest.spyOn(fs, "readdir").mockResolvedValueOnce(["2.json"] as any),
        jest
          .spyOn(fs, "readFile")
          .mockResolvedValueOnce(JSON.stringify(dumpEntity)),
        jest
          .spyOn(repository, "find")
          .mockReturnValueOnce([databaseEntity] as any)
          .mockReturnValueOnce([databaseEntity] as any),
        jest.spyOn(repository, "insert").mockResolvedValueOnce(dumpEntity),
        jest.spyOn(repository, "deleteFirstByField"),
        jest
          .spyOn(repository, "updateFirstByField")
          .mockResolvedValueOnce({ ...dumpEntity, id: databaseEntity.id }),
      ];

      const expectedResult = {
        module: "website-builder",
        name: "widget",
        type: "model",
        seeds: [
          {
            dump: dumpEntity,
            new: databaseEntity,
            old: databaseEntity,
          },
        ],
      };

      const seedResult = await repository.seed({ seeds: [] });

      expect(seedResult).toEqual(expectedResult);
      expect(repository.deleteFirstByField).not.toHaveBeenCalled();

      spys.forEach((spy) => spy.mockClear());
    });

    it("seeding relation should create entities from files in config.repository.directory if passed transform parameter", async () => {
      const dumpEntity = { id: 4, widgetId: 4 };
      const configuration = new Configuration({
        repository: {
          ...baseConfiguration,
          seed: {
            ...baseConfiguration.seed,
            name: "widgets-to-widgets",
            module: "website-builder",
            type: "relation",
            transformers: [
              {
                field: "widgetId",
                transform: (data) => {
                  const relationEntites = data.seeds
                    .find(
                      (seed) =>
                        seed.name === "widget" &&
                        seed.type === "model" &&
                        seed.module === "website-builder",
                    )
                    ?.seeds?.filter(
                      (seed) => seed.dump.id === data.entity.dump.widgetId,
                    );
                  return relationEntites?.[0].new.id;
                },
              },
            ],
          },
        },
      });
      const container = new Container();
      container
        .bind<IConfiguration>(DI.IConfiguration)
        .toConstantValue(configuration);
      container.bind<IRepository>(DI.IRepository).to(Database);

      const repository = container.get<IRepository>(DI.IRepository);

      const spys = [
        jest.spyOn(fs, "readdir").mockResolvedValueOnce(["4.json"] as any),
        jest
          .spyOn(fs, "readFile")
          .mockResolvedValueOnce(JSON.stringify(dumpEntity)),
        jest.spyOn(repository, "find").mockReturnValueOnce([
          {
            id: 1,
            widgetId: 2,
          },
        ] as any),
        jest
          .spyOn(repository, "insert")
          .mockResolvedValueOnce({ ...dumpEntity, widgetId: 5 }),
        jest
          .spyOn(repository, "deleteFirstByField")
          .mockReturnValueOnce(undefined as any),
        jest
          .spyOn(repository, "updateFirstByField")
          .mockResolvedValueOnce({ ...dumpEntity, widgetId: 5 }),
      ];

      const seedResults: ISeedResult[] = [
        {
          module: "website-builder",
          name: "widget",
          type: "model",
          seeds: [
            {
              dump: {
                id: 4,
              },
              new: {
                id: 5,
              },
              old: {
                id: 2,
              },
            },
          ],
        },
      ];
      const expectedResult = {
        module: "website-builder",
        name: "widgets-to-widgets",
        type: "relation",
        seeds: [
          {
            dump: dumpEntity,
            new: { ...dumpEntity, widgetId: 5 },
          },
        ],
      };
      const seedResult = await repository.seed({ seeds: seedResults });
      expect(seedResult).toEqual(expectedResult);
      spys.forEach((spy) => spy.mockClear());
    });
  });
});
