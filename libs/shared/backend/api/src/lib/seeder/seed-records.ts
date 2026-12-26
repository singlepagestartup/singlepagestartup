import { AsyncLocalStorage } from "node:async_hooks";
import type { ISeedResult } from "../configuration";

interface ISeed {
  directory?: string;
  ids: Map<string, string>;
  applied: ISeedResult[];
}
export const seedScope = new AsyncLocalStorage<ISeed>();

/** Resolve IDs across models and relations in one seed run. */
export async function seedRecords(
  seed: () => Promise<void>,
  directory?: string,
) {
  const scope: ISeed = { directory, ids: new Map(), applied: [] };
  return seedScope.run(scope, async () => {
    await seed();
    const totals = {
      entities: scope.applied.length,
      rows: 0,
      deleted: 0,
      remapped: 0,
      retainedNewer: 0,
    };
    for (const result of scope.applied) {
      for (const row of result.seeds) {
        totals.rows++;
        if (row.new.deletedAt) totals.deleted++;
        if (row.new.id !== row.dump.id) totals.remapped++;
        if (
          new Date(row.new.updatedAt).getTime() > Date.parse(row.dump.updatedAt)
        )
          totals.retainedNewer++;
      }
    }
    return totals;
  });
}
