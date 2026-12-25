import { and, eq, getTableColumns, inArray, ne } from "drizzle-orm";
import type { PgTable } from "drizzle-orm/pg-core";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
import { trackRepositoryRead } from "./context";
import { recordContents } from "./visibility";

/**
 * Removing an owner drops its placements by FK. A live child with no remaining
 * placement becomes standalone and readable again. Call under the owner lock.
 */
export async function wouldExposeContents(
  db: PostgresJsDatabase<any>,
  owner: PgTable,
  id: string,
) {
  for (const link of recordContents(owner)) {
    const { child, placement, childId, ownerId } = link;
    const columns = getTableColumns(child);
    await trackRepositoryRead(placement, db, undefined, { endpoints: false });
    await trackRepositoryRead(child, db);
    const linked = db
      .select({ id: childId })
      .from(placement)
      .where(eq(ownerId, id));
    // Lock children in stable order. A competing removal must see the
    // surviving placements in a fresh statement, even for hidden owners.
    const rows = await db
      .select({ id: columns.id, deletedAt: columns.deletedAt })
      .from(child)
      .where(inArray(columns.id, linked))
      .orderBy(columns.id)
      .for("update");
    if (!rows.length) continue;
    const remaining = await db
      .select({ id: childId })
      .from(placement)
      .where(and(inArray(childId, linked), ne(ownerId, id)));
    const retained = new Set(remaining.map((row) => row.id));
    if (rows.some((row) => !row.deletedAt && !retained.has(row.id)))
      return true;
  }
  return false;
}
