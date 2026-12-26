import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { configureSubjectRecordAccess } from "@sps/rbac/models/subject/backend/app/api/src/lib/bootstrap";
import { Table } from "@sps/ecommerce/models/product/backend/repository/database";
import {
  createAppAssembly,
  withConsistencyTransaction,
} from "@sps/shared-backend-api";
import { getDrizzle } from "@sps/shared-backend-database-config";
import { purgeFixtureRecord } from "./browser-cleanup";

// Only the browser creates the product. The unique slug survives a lost POST response.
export function trackAdminProduct() {
  if (!["localhost", "127.0.0.1"].includes(process.env.DATABASE_HOST ?? "")) {
    throw new Error("Product cleanup requires the local development database");
  }
  const database = getDrizzle({});
  const slug = `bdd-product-${randomUUID()}`;
  function stored() {
    return database
      .select({ id: Table.id })
      .from(Table)
      .where(eq(Table.slug, slug));
  }
  return {
    slug,
    stored,
    async cleanup() {
      const remaining = await stored();
      if (!remaining.length) return;
      const { product } =
        configureSubjectRecordAccess(createAppAssembly()).modules.ecommerce;
      await withConsistencyTransaction(database, async () => {
        for (const { id } of remaining) await purgeFixtureRecord(product, id);
      });
    },
  };
}
