import type { IDiagnosticSummary } from "@sps/shared-utils/diagnostics";

/** The server describes expiring counts by position in this immutable response.
 * Recompute from the original on every tick so resuming a tab never double-counts. */
export function ageSummary(snapshot: IDiagnosticSummary, now: number) {
  const changes = snapshot.aging?.changes;
  if (!changes?.length || changes[0].at > now) return snapshot;
  const bins = snapshot.bins.map((bin) => ({ ...bin }));
  const routes = snapshot.routes.map((route) => ({ ...route }));
  const facets = { ...snapshot.facets };
  const keys = Object.keys(facets) as (keyof typeof facets)[];
  for (const key of keys)
    facets[key] = facets[key].map((item) => ({ ...item }));
  let total = snapshot.total;
  for (const { at, indices, bucket, route } of changes) {
    if (at > now) break;
    if (bucket) {
      bins[bucket.bin][bucket.group]--;
      if (bucket.selected) total--;
    }
    for (const key of keys) {
      const index = indices[key];
      if (index !== undefined) facets[key][index].count--;
    }
    if (route !== undefined) routes[route].count--;
  }
  return {
    ...snapshot,
    total,
    bins,
    facets,
    routes: routes
      .filter((item) => item.count > 0)
      .sort((a, b) => b.count - a.count),
  };
}
