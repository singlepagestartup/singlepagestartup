/**
 * BDD Suite: Consistency reads across requests.
 * Given a process with a warm cache and a separate writer
 * When a dependency changes before delivery or an old request finishes late
 * Then the next snapshot reads current data and retains its exact dependencies.
 */
import { pgTable, uuid, integer, text, uniqueIndex } from "drizzle-orm/pg-core";
import { getDrizzle } from "@sps/shared-backend-database-config";
jest.mock("@sps/shared-backend-database-config", () => ({
  ...jest.requireActual("@sps/shared-backend-database-config"),
  getDrizzle: jest.fn(),
}));
jest.mock("@sps/providers-db/consistency", () => ({
  ConsistencyStore: jest.fn(),
}));
import { createMemoryCache } from "@sps/shared-utils";
import {
  consistencyContext,
  createSnapshotCache,
  withConsistencySnapshot,
  readDependencyKeys,
  scopeDependencyKey,
  trackRepositoryRead,
  invalidateConsistencyMemory,
  withConsistencyDatabase,
  withConsistencyTransaction,
  type IConsistencyReadContext,
} from "./index";

const table = pgTable("context_messages", {
  id: uuid("id"),
  threadId: uuid("td_id"),
  subjectId: uuid("subject_id"),
  title: text("title"),
  count: integer("count"),
});
const thread = "A4A97BA0-67F8-439E-BD73-425F3C020EA9";
const context = (): IConsistencyReadContext => ({
  dependencies: new Map(),
  resources: new Set(),
  complete: true,
  isCovered: async () => true,
});

function deferred() {
  let resolve!: () => void;
  const promise = new Promise<void>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

describe("versioned reads", () => {
  it("does not substitute a different entry while a hit is being validated", async () => {
    const pending = deferred();
    const resume = deferred();
    const current = [{ epoch: "one", valid: true }];
    const execute = jest.fn(async () => current);
    jest.mocked(getDrizzle).mockReturnValue({
      transaction: (run: (tx: object) => Promise<unknown>) => run({ execute }),
    } as any);
    const cached = createSnapshotCache<string>({ ttlMs: 30000, maxSize: 8 });
    const read = (version: string) =>
      consistencyContext.run(context(), () =>
        withConsistencySnapshot(() =>
          cached("route", async () => {
            consistencyContext
              .getStore()!
              .dependencies.set("permission", version);
            return version;
          }),
        ),
      );
    await read("1");
    execute.mockImplementationOnce(async () => {
      pending.resolve();
      await resume.promise;
      return current;
    });
    const older = read("1");
    await pending.promise;
    execute.mockResolvedValueOnce([{ epoch: "one", valid: false }]);
    expect(await read("2")).toBe("2");
    resume.resolve();
    expect(await older).toBe("1");
    execute.mockResolvedValueOnce([{ epoch: "one", valid: false }]);
    expect(await read("2")).toBe("2");
  });

  it("isolates accounts, rejects stale versions and skips writes and incomplete reads", async () => {
    let epoch = "first";
    let version = "1";
    const tx = {
      execute: jest.fn(async () => [{ epoch, valid: true }]),
    };
    const transaction = async (
      run: (database: typeof tx) => Promise<unknown>,
    ) => run(tx);
    jest.mocked(getDrizzle).mockReturnValue({ transaction } as any);
    const cached = createSnapshotCache<{ account: string; version: string }>({
      ttlMs: 30000,
      maxSize: 8,
    });
    const load = jest.fn(async (account: string) => {
      consistencyContext.getStore()!.dependencies.set(account, version);
      return { account, version };
    });
    const read = (account: string, scope = context()) =>
      consistencyContext.run(scope, () =>
        withConsistencySnapshot(() => cached(account, () => load(account))),
      );
    const first = await read("a");
    first.account = "changed";
    const next = context();
    expect(await read("a", next)).toEqual({ account: "a", version: "1" });
    expect(next.dependencies.get("a")).toBe("1");
    expect(load).toHaveBeenCalledTimes(1);
    expect((await read("b")).account).toBe("b");
    version = "2";
    tx.execute.mockResolvedValueOnce([{ epoch, valid: false }]);
    expect((await read("a")).version).toBe("2");
    epoch = "second";
    version = "3";
    expect((await read("a")).version).toBe("3");
    version = "uncommitted";
    expect((await read("a", { ...context(), database: {} })).version).toBe(
      "uncommitted",
    );
    expect((await read("a", { ...context(), complete: false })).version).toBe(
      "uncommitted",
    );
    expect((await read("a")).version).toBe("3");
  });
});

describe("automatic repository dependencies", () => {
  const routes = () =>
    pgTable(
      "context_routes",
      {
        kind: text("kind").notNull(),
        method: text("verb").notNull(),
        path: text("path").notNull(),
      },
      (row) => [
        uniqueIndex("routes_unique").on(row.kind, row.method, row.path),
      ],
    );
  const exact = [
    { column: "path", method: "eq", value: "/café/a|b" },
    { column: "kind", method: "eq", value: "HTTP" },
    { column: "method", method: "eq", value: "GET" },
  ];

  it("uses physical text keys in index order only for full scalar equalities", () => {
    const table = routes();
    const indexes = [["kind", "verb", "path"]];
    const read = (and: typeof exact) =>
      readDependencyKeys(table, { and }, indexes);
    const keys = read(exact);
    expect(keys).toEqual([
      "public.context_routes|reset",
      scopeDependencyKey(
        "public.context_routes",
        "=",
        "kind\0HTTP\0verb\0GET\0path\0/café/a|b",
      ),
    ]);
    expect(read([...exact].reverse())).toEqual(keys);
    for (const column of exact)
      expect(
        read(
          exact.map((item) =>
            item === column ? { ...item, value: item.value + "x" } : item,
          ),
        ),
      ).not.toEqual(keys);
    expect(read(exact.slice(1))).toHaveLength(17);
    expect(
      read([{ ...exact[0], method: "like" }, ...exact.slice(1)]),
    ).toHaveLength(17);
  });

  it.each([false, true])(
    "uses only the installed trigger keys (indexed=%s)",
    async (indexed) => {
      const table = routes();
      const database = {
        execute: jest
          .fn(async () => [] as unknown[])
          .mockResolvedValueOnce(
            indexed
              ? [{ tgargs: Buffer.from('[]\0[["kind","verb","path"]]\0') }]
              : [],
          ),
      };
      for (let n = 0; n < 2; n++) {
        const state = context();
        await consistencyContext.run(state, () =>
          trackRepositoryRead(table, database, { and: exact }),
        );
        expect(state.complete).toBe(true);
        expect(state.dependencies.size).toBe(indexed ? 2 : 17);
      }
      // One schema lookup and two independent reads of current versions.
      expect(database.execute).toHaveBeenCalledTimes(3);
    },
  );

  it("derives a physical equality scope from the existing Table", () => {
    expect(
      readDependencyKeys(table, {
        and: [{ column: "threadId", method: "eq", value: thread }],
      }),
    ).toEqual([
      "public.context_messages|reset",
      scopeDependencyKey(
        "public.context_messages",
        "td_id",
        thread.toLowerCase(),
      ),
    ]);
  });
  it("uses an AND equality scope without reproducing SQL predicates", () => {
    expect(
      readDependencyKeys(table, {
        and: [
          { column: "title", method: "ilike", value: "test" },
          { column: "threadId", method: "eq", value: thread },
        ],
      }),
    ).toHaveLength(2);
  });
  it("tracks every UUID branch that can add or remove a row", () => {
    expect(
      readDependencyKeys(table, {
        or: [
          { column: "threadId", method: "eq", value: thread },
          { column: "subjectId", method: "eq", value: thread },
        ],
      }),
    ).toEqual([
      "public.context_messages|reset",
      scopeDependencyKey(
        "public.context_messages",
        "td_id",
        thread.toLowerCase(),
      ),
      scopeDependencyKey(
        "public.context_messages",
        "subject_id",
        thread.toLowerCase(),
      ),
    ]);
  });
  it("tracks the collection when any OR branch lacks a UUID dependency", () => {
    expect(
      readDependencyKeys(table, {
        or: [
          { column: "threadId", method: "eq", value: thread },
          { column: "title", method: "eq", value: thread },
        ],
      }),
    ).toHaveLength(17);
  });
  it("conservatively tracks collection candidates for range/count/top-K", () => {
    expect(
      readDependencyKeys(table, {
        and: [{ column: "count", method: "gte", value: 4 }],
      }),
    ).toHaveLength(17);
  });
  it("does not subscribe a literal empty IN predicate to a collection", () => {
    expect(
      readDependencyKeys(table, {
        and: [{ column: "id", method: "inArray", value: [] }],
      }),
    ).toEqual([]);
  });
  it("collapses a large descriptor using its earliest collection snapshot", async () => {
    const scope = context();
    await consistencyContext.run(scope, async () => {
      for (let i = 0; i < 270; i++)
        await trackRepositoryRead(
          table,
          { execute: async () => [] },
          {
            and: [
              {
                column: "id",
                method: "eq",
                value: `00000000-0000-0000-0000-${String(i).padStart(12, "0")}`,
              },
            ],
          },
        );
    });
    expect(scope.complete).toBe(true);
    expect(scope.dependencies.size).toBeLessThanOrEqual(256);
    expect([...scope.dependencies.keys()]).toContain(
      "public.context_messages|*|0",
    );
  });
  it("propagates incomplete child/savepoint reads without changing another operation's DB", async () => {
    const scope = context();
    const tx = { transaction: "one" };
    await consistencyContext.run(scope, () =>
      withConsistencyDatabase(tx, async () => {
        expect(consistencyContext.getStore()?.database).toBe(tx);
        consistencyContext.getStore()!.complete = false;
      }),
    );
    expect(scope.complete).toBe(false);
    expect(scope.database).toBeUndefined();
  });
  it("removes files from a successful savepoint when the outer commit fails", async () => {
    const remove = jest.fn(async () => {});
    const savepoint = {};
    const outer = {
      transaction: (operation: (tx: unknown) => Promise<void>) =>
        operation(savepoint),
    };
    const database = {
      transaction: async (operation: (tx: unknown) => Promise<void>) => {
        await operation(outer);
        throw new Error("commit failed");
      },
    };
    const run = (db: unknown, operation: () => Promise<void>) =>
      withConsistencyTransaction(
        db as Parameters<typeof withConsistencyTransaction>[0],
        operation,
      );
    await expect(
      run(database, () =>
        run(outer, async () => {
          consistencyContext.getStore()?.rollbackEffects?.push(remove);
        }),
      ),
    ).rejects.toThrow("commit failed");
    expect(remove).toHaveBeenCalledTimes(1);
  });

  it("dispatches after the outer commit and drops effects from rolled-back savepoints", async () => {
    const calls: string[] = [];
    const execute = (db: unknown, operation: () => Promise<void>) =>
      withConsistencyTransaction(
        db as Parameters<typeof withConsistencyTransaction>[0],
        operation,
      );
    const savepoint = {
      transaction: (operation: (tx: unknown) => Promise<void>) => operation({}),
    };
    const db = {
      transaction: async (operation: (tx: unknown) => Promise<void>) => {
        await operation(savepoint);
        calls.push("committed");
      },
    };
    await execute(db, async () => {
      await execute(savepoint, async () => {
        consistencyContext.getStore()!.commitEffects!.push(async () => {
          calls.push("sent");
        });
      });
      await expect(
        execute(savepoint, async () => {
          consistencyContext.getStore()!.commitEffects!.push(async () => {
            calls.push("discarded");
          });
          throw new Error("rollback");
        }),
      ).rejects.toThrow("rollback");
      expect(calls).toEqual([]);
    });
    expect(calls).toEqual(["committed", "sent"]);
  });

  it("records membership even when a read has no results", async () => {
    const scope = context();
    const db = { execute: jest.fn(async () => []) };
    await consistencyContext.run(scope, () =>
      trackRepositoryRead(table, db, {
        and: [{ column: "threadId", method: "eq", value: thread }],
      }),
    );
    expect(scope.dependencies.size).toBe(2);
    expect([...scope.dependencies.values()]).toEqual(["0", "0"]);
  });
  it("does not mix concurrent operation scopes or overwrite an earlier observation", async () => {
    const a = context(),
      b = context();
    await Promise.all(
      [a, b].map((scope, i) =>
        consistencyContext.run(scope, async () => {
          await Promise.resolve();
          await trackRepositoryRead(
            table,
            { execute: async () => [] },
            {
              and: [
                {
                  column: "threadId",
                  method: "eq",
                  value: `00000000-0000-0000-0000-${String(i).padStart(12, "0")}`,
                },
              ],
            },
          );
        }),
      ),
    );
    expect([...a.dependencies.keys()]).not.toEqual([...b.dependencies.keys()]);
    expect(consistencyContext.getStore()).toBeUndefined();
  });
  it("propagates and invalidates dependencies through existing memory caches", async () => {
    const cache = createMemoryCache({ ttlMs: 10000 });
    const first = context();
    await consistencyContext.run(first, async () => {
      await trackRepositoryRead(
        table,
        { execute: async () => [] },
        { and: [{ column: "threadId", method: "eq", value: thread }] },
      );
      cache.set("permission", true);
    });
    const second = context();
    consistencyContext.run(second, () =>
      expect(cache.get("permission")).toBe(true),
    );
    expect(second.dependencies).toEqual(first.dependencies);
    invalidateConsistencyMemory([...first.dependencies.keys()]);
    expect(cache.get("permission")).toBeUndefined();
  });
});
