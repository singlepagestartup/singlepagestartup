import { sql } from "drizzle-orm";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
import { ConsistencyStore } from "@sps/providers-db";
import { consistencyContext } from "@sps/shared-backend-api";

/** Check a recorded read against live generations in the fixture transaction.
 * Updates remain invisible to other connections and roll back with the fixture.
 */
export async function observeRead<T>(
  database: Pick<PostgresJsDatabase, "execute">,
  read: () => Promise<T>,
) {
  const store = new ConsistencyStore();
  const context = {
    database,
    complete: true,
    resources: new Set<string>(),
    dependencies: new Map<string, string>(),
    isCovered: (name: string) => store.covered(name),
  };
  const value = await consistencyContext.run(context, read);
  if (!context.complete || !context.dependencies.size) {
    throw new Error("The read did not return a reusable consistency snapshot");
  }

  const versions = JSON.stringify(Object.fromEntries(context.dependencies));
  async function stale() {
    const [result] = await database.execute<{ stale: boolean }>(sql`
      SELECT EXISTS (
        SELECT 1 FROM jsonb_each_text(${versions}::jsonb) observed
        LEFT JOIN sps_consistency.generation current_version USING (key)
        WHERE observed.value <> coalesce(current_version.version::text, '0')
      ) AS stale
    `);
    return result.stale;
  }
  if (await stale()) throw new Error("A fresh read is already stale");
  return { value, keys: [...context.dependencies.keys()], stale };
}
