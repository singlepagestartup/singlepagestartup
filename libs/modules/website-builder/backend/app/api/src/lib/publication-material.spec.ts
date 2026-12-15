import { randomUUID } from "node:crypto";
import { getTableColumns, getTableName } from "drizzle-orm";
import { drizzle } from "drizzle-orm/pg-proxy";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
import { Table as File } from "@sps/file-storage/models/file/backend/repository/database";
import { Table as Feature } from "@sps/website-builder/models/feature/backend/repository/database";
import { Table as WidgetFeature } from "@sps/website-builder/relations/widgets-to-features/backend/repository/database";
import { Table as FeatureFile } from "@sps/website-builder/relations/features-to-file-storage-module-files/backend/repository/database";
import { PublicationMaterialRepository } from "@sps/website-builder/models/widget/backend/app/api/src/lib/repository/publication-material";

jest.mock("@sps/shared-backend-api", () => ({
  trackRepositoryRead: jest.fn(),
}));

function featureFixture(shared = false) {
  const widgetId = randomUUID();
  const linkId = randomUUID();
  const featureId = randomUUID();
  const attachmentId = randomUUID();
  const fileId = randomUUID();
  const database = drizzle(async (sql) => {
    const table = sql.match(/from "([^"]+)"/)?.[1];
    switch (table) {
      case getTableName(WidgetFeature):
        if (sql.includes("order by")) {
          return { rows: [[linkId, widgetId, featureId]] };
        }
        // Every incoming edge must belong to this Widget before the author can replace it.
        return { rows: shared ? [[linkId], [randomUUID()]] : [[linkId]] };
      case getTableName(Feature):
        return {
          rows: [
            Object.keys(getTableColumns(Feature)).map((key) =>
              key === "id" ? featureId : null,
            ),
          ],
        };
      case getTableName(FeatureFile):
        return { rows: [[attachmentId, featureId, fileId]] };
      case getTableName(File):
        return { rows: [[fileId]] };
      default:
        return { rows: [] };
    }
  });
  const reader = new PublicationMaterialRepository(
    database as unknown as PostgresJsDatabase,
  );
  return { reader, widgetId, linkId, featureId, attachmentId };
}

it("returns exact paths for the item and both links while leaving the file under its own access policy", async () => {
  const { reader, widgetId, linkId, featureId, attachmentId } =
    featureFixture();
  await expect(reader.recordPaths(widgetId)).resolves.toEqual(
    [
      `/api/website-builder/features/${featureId}`,
      `/api/website-builder/widgets-to-features/${linkId}`,
      `/api/website-builder/features-to-file-storage-module-files/${attachmentId}`,
    ].sort(),
  );
});

it("rejects a shared descendant before returning paths for grants", async () => {
  const { reader, widgetId } = featureFixture(true);
  await expect(reader.recordPaths(widgetId)).rejects.toThrow(
    "invalid association",
  );
});
