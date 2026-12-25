import { AsyncLocalStorage } from "node:async_hooks";
import type { ISeedResult } from "../configuration";

interface ISeed {
  directory?: string;
  ids: Map<string, string>;
  applied: ISeedResult[];
  validate: ((seeds: ISeedResult[]) => Promise<void>)[];
}
export const seedScope = new AsyncLocalStorage<ISeed>();

/** Resolve IDs across models and relations, then check grants before commit. */
export async function seedRecords(
  seed: () => Promise<void>,
  directory?: string,
) {
  const scope: ISeed = { directory, ids: new Map(), applied: [], validate: [] };
  return seedScope.run(scope, async () => {
    await seed();
    for (const check of scope.validate) await check(scope.applied);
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
