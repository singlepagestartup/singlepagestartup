/**
 * BDD Suite #603
 * Given an installation adding deletedAt to an existing relation,
 * When the API checks capture before serving cached collections,
 * Then it refuses stale registration or incomplete endpoint tracking and
 * accepts a migrated relation even if PostgreSQL reordered its UUID columns.
 */
import { ConsistencyStore } from ".";

const mockSql = jest.fn();
jest.mock("@sps/shared-backend-database-config", () => ({
  ...jest.requireActual("@sps/shared-backend-database-config"),
  getPostgresClient: () => mockSql,
}));

const relation = {
  resource: "public.article_category",
  topic: "blog.categories-to-articles",
  columns: {
    id: "id",
    categoryId: "category_id",
    articleId: "article_id",
    deletedAt: "deleted_at",
  },
};

function checkCoverage(registered: boolean, captured: string[]) {
  // Substitute only the provider metadata and PostgreSQL catalog response.
  const catalog = {
    resource: relation.resource,
    registered,
    hasTruncate: true,
    uuidColumns: ["id", "category_id", "article_id"],
    rowArgs: Buffer.from(JSON.stringify(captured) + "\0[]\0"),
    textIndexes: [],
  };
  mockSql
    .mockReset()
    .mockResolvedValueOnce([{ indexed: true }])
    .mockReturnValueOnce([])
    .mockResolvedValueOnce([catalog]);
  return new ConsistencyStore().assertCoverage([relation]);
}

it("reports the unmigrated relation even with all UUIDs captured", async () => {
  await expect(
    checkCoverage(false, ["article_id", "category_id", "id"]),
  ).rejects.toThrow(relation.resource);
});

it("rejects a trigger missing one of the endpoints", async () => {
  await expect(checkCoverage(true, ["id", "article_id"])).rejects.toThrow(
    relation.resource,
  );
});

it("allows startup with complete coverage after migration", async () => {
  await expect(
    checkCoverage(true, ["article_id", "id", "category_id"]),
  ).resolves.toBe(1);
});
