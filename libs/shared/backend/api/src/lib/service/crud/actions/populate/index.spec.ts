import { z } from "zod";
import { POPULATE_LIMITS } from "@sps/shared-utils";
import { Action, createPopulateRegistry } from "./index";
import type { IPopulateSource, TRow } from "./links";

function fixture(
  table: string,
  rows: TRow[],
  references: Record<string, string> = {},
) {
  const reads: string[][] = [];
  const service: IPopulateSource = {
    repository: {
      configuration: {
        repository: {
          seed: {
            module: "test",
            type: Object.keys(references).length ? "relation" : "model",
          },
        },
      },
    } as IPopulateSource["repository"],
    describe: () => ({
      table,
      columns: Object.keys(rows[0] ?? {}),
      references: Object.entries(references).map(([column, target]) => ({
        column,
        table: target,
        targetColumn: "id",
      })),
    }),
    populateLinks: () => [],
    async readPopulateRows({ params }) {
      const filter = params?.filters?.and[0];
      const ids =
        filter && Array.isArray(filter.value)
          ? filter.value.map(String)
          : undefined;
      reads.push(ids ?? []);
      return rows
        .filter((row) => !filter || ids?.includes(String(row[filter.column])))
        .slice(0, params?.limit);
    },
  };
  return { service, reads };
}

function tasks() {
  const registry = createPopulateRegistry();
  const task = fixture("task", [{ id: "A" }, { id: "B" }, { id: "C" }]);
  const pairs = fixture(
    "pair",
    [
      { id: "1", taskId: "A", relatedTaskId: "B" },
      { id: "2", taskId: "A", relatedTaskId: "B" },
      { id: "3", taskId: "B", relatedTaskId: "C" },
      { id: "4", taskId: "C", relatedTaskId: "A" },
      { id: "5", taskId: "A", relatedTaskId: "hidden" },
    ],
    { taskId: "task", relatedTaskId: "task" },
  );
  Object.assign(pairs.service, { populateParentKey: "taskId" });
  for (const [route, service] of [
    ["/tasks", task.service],
    ["/tasks-to-tasks", pairs.service],
  ] as const) {
    registry.register(route, service);
    service.populateLinks = () => registry.links(service);
  }
  return { task, pairs };
}

describe("Recursive service populate", () => {
  it("only follows a declared target for a polymorphic relation", async () => {
    const links = fixture(
      "links",
      [
        { id: "1", module: "blog", widgetId: "shared" },
        { id: "2", module: "other", widgetId: "shared" },
        { id: "3", module: "unknown", widgetId: "shared" },
      ],
      { parentId: "parent" },
    );
    const blog = fixture("blog", [{ id: "shared", title: "blog" }]);
    const other = fixture("other", [{ id: "shared", title: "other" }]);
    expect(await new Action().execute(links.service, {})).toEqual([]);
    expect(links.reads).toEqual([]);
    links.service.populateLinks = () =>
      [blog, other].map(({ service }) => ({
        field: "widget",
        many: false,
        service,
        sourceKey: "widgetId",
        targetKey: "id",
        matches: (row: TRow) => row.module === service.describe()?.table,
      }));
    expect(await new Action().execute(links.service, {})).toMatchObject([
      { id: "1", widget: { title: "blog" } },
      { id: "2", widget: { title: "other" } },
    ]);
  });

  it("stops an excessively deep acyclic graph", async () => {
    let root = fixture("last", [{ id: "id" }]).service;
    for (let i = 0; i < POPULATE_LIMITS.depth; i++) {
      const child = root;
      root = fixture(String(i), [{ id: "id" }]).service;
      root.populateLinks = () => [
        {
          field: "links",
          many: true,
          sourceKey: "id",
          targetKey: "id",
          service: child,
        },
      ];
    }
    await expect(new Action().execute(root, {})).rejects.toThrow(
      "traversal limit",
    );
  });

  it("batches repeated endpoints, removes missing links and cuts cycles per root", async () => {
    const { task, pairs } = tasks();
    const rows = await new Action().execute(task.service, {});
    expect(task.reads).toEqual([[], ["B", "C", "A", "hidden"]]);
    expect(pairs.reads).toEqual([["A", "B", "C"]]);
    const b = {
      id: "B",
      tasksToTasks: [
        {
          id: "3",
          taskId: "B",
          relatedTaskId: "C",
          relatedTask: { id: "C", tasksToTasks: [] },
        },
      ],
    };
    expect(rows[0]).toEqual({
      id: "A",
      tasksToTasks: ["1", "2"].map((id) => ({
        id,
        taskId: "A",
        relatedTaskId: "B",
        relatedTask: b,
      })),
    });
    expect(rows[2].tasksToTasks).toMatchObject([{ relatedTask: { id: "A" } }]);
    expect(JSON.stringify(rows)).not.toContain("hidden");
    expect((await task.service.readPopulateRows({}))[0]).toEqual({ id: "A" });
  });

  it("keeps scoped rows out of default reads and projects each record", async () => {
    const { task } = tasks();
    task.service.repository.configuration!.repository.outputSchema = z.object({
      id: z.string(),
    });
    const rows = await new Action().execute(
      task.service,
      {},
      { read: async () => [{ id: "A", secret: "scoped" }] },
    );
    expect(JSON.stringify(rows)).not.toContain("scoped");
    expect(task.reads[0]).toEqual(["B", "hidden"]);
    expect(task.reads).toContainEqual(["A"]);
    expect(rows[0]).toMatchObject({ id: "A" });
  });

  it("excludes sensitive sources and rejects unknown branches", async () => {
    const { task, pairs } = tasks();
    pairs.service.repository.configuration!.repository.sensitive = true;
    const rows = await new Action().execute(task.service, {});
    expect(rows[0].tasksToTasks).toEqual([]);
    expect(pairs.reads).toEqual([]);
    await expect(
      new Action().execute(
        task.service,
        {},
        { children: { unregistered: {} } },
      ),
    ).rejects.toThrow("Unknown populate relation");
  });

  it("fails closed on overflow including repeated materializations", async () => {
    const source = fixture(
      "article",
      Array.from({ length: POPULATE_LIMITS.rows + 1 }, (_, id) => ({
        id: String(id),
      })),
    );
    await expect(new Action().execute(source.service, {})).rejects.toThrow(
      "row limit",
    );
    const { task } = tasks();
    await expect(
      new Action().execute(task.service, { params: { limit: -1 } }),
    ).rejects.toThrow("Invalid populate limit");
    const repeated = fixture(
      "items",
      Array.from({ length: 10 }, () => ({
        id: "one",
        text: "x".repeat(POPULATE_LIMITS.bytes / 8),
      })),
    );
    await expect(new Action().execute(repeated.service, {})).rejects.toThrow(
      "size limit",
    );
  });
});
