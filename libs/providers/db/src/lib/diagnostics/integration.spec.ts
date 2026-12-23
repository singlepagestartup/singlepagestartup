/**
 * BDD Suite #385
 * Given two installation-specific diagnostic indexes containing synthetic errors,
 * When delivery retries, administrators search and paginate, and cleanup resumes,
 * Then each operation observes only its own installation, preserves the original
 * events and attribution, and applies the same fourteen-day expiration boundary.
 */
import { randomUUID } from "node:crypto";
import {
  getDrizzle,
  getPostgresClient,
  resetPostgresClient,
} from "@sps/shared-backend-database-config";
import { diagnosticSummary, type IDiagnosticEvent } from "@sps/shared-utils";
import { DiagnosticsStore, InvalidDiagnosticsQuery } from ".";
import { RETENTION_MS } from "./utils";

describe("Installation-scoped diagnostics", () => {
  // The API initializes Drizzle on the same connection pool. Its timestamp
  // parsers differ from a standalone postgres.js collector.
  getDrizzle({});
  const sql = getPostgresClient();
  const initialTime = Date.parse("2026-12-20T12:00:00.000Z");
  let now: number;
  let source: string;
  let otherSource: string;
  let store: DiagnosticsStore;
  let other: DiagnosticsStore;

  beforeEach(() => {
    now = initialTime;
    source = `diagnostics-test:${randomUUID()}`;
    otherSource = `diagnostics-test:${randomUUID()}`;
    store = new DiagnosticsStore(source, sql, () => new Date(now));
    other = new DiagnosticsStore(otherSource, sql, () => new Date(now));
  });

  afterEach(async () => {
    const sources = [source, otherSource];
    await sql`DELETE FROM sps_diagnostics.event WHERE source = ANY(${sources}::text[])`;
    await sql`DELETE FROM sps_diagnostics.delivery WHERE source = ANY(${sources}::text[])`;
    await sql`DELETE FROM sps_diagnostics.cleanup WHERE source = ANY(${sources}::text[])`;
  });

  afterAll(async () => {
    await sql.end();
    await resetPostgresClient();
  });

  const event = (fields: Partial<IDiagnosticEvent> = {}): IDiagnosticEvent => ({
    eventId: randomUUID(),
    occurredAt: new Date(now - 10 * 60 * 1000).toISOString(),
    event: "runtime.error",
    ...fields,
  });
  const period = "retention" as const;
  const ids = (page: Awaited<ReturnType<DiagnosticsStore["events"]>>) =>
    page.events.map((row) => row.eventId);

  it("finds exact request and confirmed subject IDs without carrying metadata across records or sources", async () => {
    const requestId = randomUUID();
    const subjectId = randomUUID();
    const traceId = randomUUID();
    const api = event({
      event: "api.error",
      actor: "subject",
      subjectId,
      requestId,
      traceId,
      method: "POST",
      route: "/api/example/:id",
      status: 500,
    });
    const runtime = event({
      requestId,
      actor: "unverified",
      subjectId,
      traceId,
    });
    const telegram = event({ event: "api.telegram.unavailable", requestId });
    const forbidden = event({
      event: "api.error",
      requestId: randomUUID(),
      traceId,
      subjectId,
      actor: "subject",
      status: 403,
      method: "GET",
      route: "/api/example/:id",
    });
    const background = event({
      event: "consistency.renew.exhausted",
      code: "40P01",
    });
    await store.deliver({
      stream: "node-1",
      cursor: "1",
      records: [
        {
          ...api,
          rawException: "synthetic excluded field",
        } as IDiagnosticEvent,
        runtime,
        telegram,
        forbidden,
        background,
      ],
    });
    const foreign = event({ requestId, subjectId, actor: "subject" });
    await other.deliver({
      stream: "node-1",
      cursor: "1",
      records: [foreign, api],
    });

    const request = await store.events({
      period,
      query: requestId,
      scope: "requestId",
    });
    expect(new Set(ids(request))).toEqual(
      new Set([api.eventId, runtime.eventId, telegram.eventId]),
    );
    const subject = await store.events({
      period,
      query: subjectId.toUpperCase(),
      scope: "subjectId",
    });
    expect(new Set(ids(subject))).toEqual(
      new Set([api.eventId, forbidden.eventId]),
    );
    await expect(store.detail(foreign.eventId)).resolves.toBeUndefined();
    const detail = await store.detail(api.eventId);
    expect(detail).toMatchObject({
      record: api,
      requestCount: 3,
      subjectCount: 2,
    });
    expect(detail?.record).not.toHaveProperty("rawException");
    expect(new Set(detail?.related.map((row) => row.eventId))).toEqual(
      new Set([api.eventId, runtime.eventId, telegram.eventId]),
    );
    const runtimeDetail = await store.detail(runtime.eventId);
    expect(runtimeDetail).toMatchObject({ requestCount: 3, subjectCount: 0 });
    expect(runtimeDetail?.record).not.toHaveProperty("subjectId");
    expect(runtimeDetail?.record).not.toHaveProperty("status");
    expect(await store.events({ period, query: traceId })).toMatchObject({
      events: [],
    });
    await expect(
      store.events({ period, query: requestId.slice(0, 8) }),
    ).rejects.toBeInstanceOf(InvalidDiagnosticsQuery);

    const complete = await store.events({ period });
    const first = await store.events({
      period,
      limit: 2,
      until: complete.until,
    });
    const second = await store.events({
      period,
      limit: 2,
      until: first.until,
      cursor: first.nextCursor,
    });
    const third = await store.events({
      period,
      limit: 2,
      until: first.until,
      cursor: second.nextCursor,
    });
    expect([...ids(first), ...ids(second), ...ids(third)]).toEqual(
      ids(complete),
    );
    expect(third.nextCursor).toBeUndefined();
    await expect(
      store.events({
        period,
        status: ["500"],
        until: first.until,
        cursor: first.nextCursor,
      }),
    ).rejects.toBeInstanceOf(InvalidDiagnosticsQuery);
    await expect(
      other.events({ period, until: first.until, cursor: first.nextCursor }),
    ).rejects.toBeInstanceOf(InvalidDiagnosticsQuery);
  });

  it("aggregates the filtered period before pagination, recalculates self-excluding facets and respects bin boundaries", async () => {
    const requestId = randomUUID();
    const api = event({
      event: "api.error",
      status: 500,
      method: "POST",
      route: "/api/example/:id",
      requestId,
    });
    const forbidden = event({
      event: "api.error",
      status: 403,
      method: "GET",
      route: "/api/example/:id",
      requestId,
    });
    const runtime = event({ requestId });
    const older = event({
      occurredAt: new Date(now - 11 * 60 * 1000).toISOString(),
    });
    const boundary = event({
      occurredAt: new Date(now - 12 * 60 * 1000).toISOString(),
    });
    await store.deliver({
      stream: "node-1",
      cursor: "1",
      records: [api, forbidden, runtime, older, boundary],
    });
    const filtered = await store.summary({
      period: "hour",
      status: ["500", "none"],
      event: ["api.error", "runtime.error", "future.event"],
      limit: 1,
    });
    expect(filtered.total).toBe(4);
    expect(filtered.bins).toHaveLength(30);
    expect(filtered.bins[24]).toMatchObject({ server: 0, client: 0, other: 2 });
    expect(filtered.bins[25]).toMatchObject({ server: 1, client: 0, other: 1 });
    expect(filtered.facets.status).toEqual(
      expect.arrayContaining([
        { value: "500", count: 1 },
        { value: "403", count: 1 },
        { value: "none", count: 3 },
      ]),
    );
    expect(filtered.facets.event).toEqual(
      expect.arrayContaining([
        { value: "future.event", count: 0 },
        { value: "runtime.error", count: 3 },
      ]),
    );
    expect(filtered.routes.map((row) => [row.route, row.count])).toEqual([
      ["POST /api/example/:id", 1],
    ]);
    const page = await store.summary({
      period: "hour",
      status: ["500", "none"],
      event: ["api.error", "runtime.error", "future.event"],
      until: filtered.until,
      cursor: filtered.nextCursor,
      limit: 1,
    });
    expect(page.routes.map((row) => [row.route, row.count])).toEqual([
      ["none", 3],
    ]);
    expect(page.total).toBe(4);
    expect(page.nextCursor).toBeUndefined();

    const bin = await store.summary({
      period: "hour",
      status: ["500", "none"],
      bin: 25,
    });
    expect(bin.bins).toEqual(filtered.bins);
    expect(bin.total).toBe(2);
    expect(
      new Set(
        ids(
          await store.events({
            period: "hour",
            bin: 25,
            status: ["500", "none"],
          }),
        ),
      ),
    ).toEqual(new Set([api.eventId, runtime.eventId]));
    const exactError = await store.events({
      period,
      summary: [diagnosticSummary(api)],
    });
    expect(ids(exactError)).toEqual([api.eventId]);
    const empty = await store.summary({ period, status: [] });
    expect(empty.total).toBe(0);
    expect(empty.facets.status).toHaveLength(3);
    expect(empty.facets.event).toEqual([]);
    const conflicting = await store.summary({
      period,
      status: ["500"],
      route: ["GET /api/example/:id"],
    });
    expect(conflicting.total).toBe(0);
    expect(conflicting.facets.status).toEqual(
      expect.arrayContaining([
        { value: "500", count: 0 },
        { value: "403", count: 1 },
      ]),
    );
    expect(conflicting.facets.route).toEqual(
      expect.arrayContaining([
        { value: "GET /api/example/:id", count: 0 },
        { value: "POST /api/example/:id", count: 1 },
      ]),
    );
  });

  it("excludes a single route without losing routes beyond the first hundred choices", async () => {
    await store.deliver({
      stream: "node",
      cursor: "1",
      records: Array.from({ length: 101 }, (_, index) =>
        event({ method: "GET", route: "/r" + String(index).padStart(3, "0") }),
      ),
    });
    const first = await store.summary({ period });
    expect(first.facets.route).toHaveLength(100);
    const query = { period, route: { exclude: ["GET /r000"] }, limit: 100 };
    const filtered = await store.summary(query);
    expect(filtered.total).toBe(100);
    expect(filtered.facets.route).toContainEqual({
      value: "GET /r000",
      count: 1,
    });
    const { events } = await store.events(query);
    expect(events).toHaveLength(100);
    expect(events.some((row) => row.route === "/r100")).toBe(true);
    expect(events.some((row) => row.route === "/r000")).toBe(false);
  });

  it("keeps a route on one page when its error count drops between requests", async () => {
    const route = (path: string, age: number) =>
      event({
        method: "GET",
        route: path,
        occurredAt: new Date(now - age).toISOString(),
      });
    await store.deliver({
      stream: "node",
      cursor: "1",
      records: [
        route("/a", RETENTION_MS - 1),
        route("/a", 100),
        route("/b", 200),
        route("/c", 200),
      ],
    });
    const first = await store.summary({ period, limit: 1 });
    expect(first.routes).toMatchObject([{ route: "GET /a", count: 2 }]);
    expect(first.nextCursor).toBeDefined();

    now += 1;
    const second = await store.summary({
      period,
      limit: 1,
      until: first.until,
      cursor: first.nextCursor,
    });
    expect(second.nextCursor).toBeDefined();
    const third = await store.summary({
      period,
      limit: 1,
      until: first.until,
      cursor: second.nextCursor,
    });
    expect(
      [first, second, third].flatMap((page) =>
        page.routes.map((row) => row.route),
      ),
    ).toEqual(["GET /a", "GET /b", "GET /c"]);
    expect(third.nextCursor).toBeUndefined();
  });

  it("commits one cursor with its records, deduplicates replay and resumes after a failed transaction", async () => {
    const first = event();
    const second = event();
    const deliveries = await Promise.all([
      store.deliver({ stream: "node-1", cursor: "a", records: [first] }),
      store.deliver({ stream: "node-1", cursor: "b", records: [second] }),
    ]);
    expect(deliveries.filter((result) => result.applied)).toHaveLength(1);
    const winner = deliveries.find((result) => result.applied)!;
    const saved = winner.cursor === "a" ? first : second;
    expect(await store.checkpoint("node-1")).toBe(winner.cursor);
    expect(ids(await store.events({ period }))).toEqual([saved.eventId]);
    const replay = await store.deliver({
      stream: "node-2",
      cursor: "1",
      records: [{ ...saved, occurredAt: new Date(now).toISOString() }],
    });
    expect(replay).toMatchObject({ applied: true, inserted: 0 });
    expect((await store.detail(saved.eventId))?.record).toEqual(saved);

    await expect(
      store.deliver({
        stream: "node-1",
        previousCursor: winner.cursor,
        cursor: "failed",
        records: [event(), event({ eventId: "invalid" })],
      }),
    ).rejects.toThrow();
    expect(await store.checkpoint("node-1")).toBe(winner.cursor);
    expect(ids(await store.events({ period }))).toEqual([saved.eventId]);
    now += 1;
    expect(
      await store.deliver({
        stream: "node-1",
        previousCursor: winner.cursor,
        cursor: "next",
        records: [event()],
        coverageGap: true,
      }),
    ).toMatchObject({ applied: true, inserted: 1 });
    expect(await store.checkpoint("node-1")).toBe("next");
    expect(await store.summary({ period })).toMatchObject({
      gapAt: new Date(now).toISOString(),
      startedAt: new Date(now).toISOString(),
      total: 2,
    });
  });

  it("hides expired records at the exact deadline before physical cleanup and rejects late replay", async () => {
    const expired = event({
      occurredAt: new Date(now - RETENTION_MS).toISOString(),
    });
    const nearExpiry = event({
      occurredAt: new Date(now - RETENTION_MS + 1).toISOString(),
    });
    const fresh = event({ status: 403 });
    expect(
      await store.deliver({
        stream: "node",
        cursor: "1",
        records: [expired, nearExpiry, fresh],
      }),
    ).toMatchObject({ inserted: 2 });
    await other.deliver({ stream: "node", cursor: "1", records: [nearExpiry] });
    const expiry = new Date(now + 1).toISOString();
    const before = await store.events({ period });
    expect(before).toMatchObject({ expiresAt: expiry });
    expect(await store.detail(nearExpiry.eventId)).toMatchObject({
      expiresAt: expiry,
    });
    expect(await store.summary({ period, status: ["403"] })).toMatchObject({
      total: 1,
      expiresAt: expiry,
    });
    const counts = await store.summary({ period });
    expect(counts.aging?.changes).toEqual([
      expect.objectContaining({
        at: now + 1,
        bucket: expect.objectContaining({ bin: 0, selected: true }),
      }),
    ]);
    const filtered = await store.summary({ period, status: ["403"] });
    expect(filtered.aging?.changes[0]).toMatchObject({
      indices: { status: expect.any(Number) },
    });
    expect(filtered.aging?.changes[0].bucket).toBeUndefined();
    now += 1;
    await expect(store.detail(nearExpiry.eventId)).resolves.toBeUndefined();
    expect(ids(await store.events({ period, until: before.until }))).toEqual([
      fresh.eventId,
    ]);
    expect(await store.summary({ period, until: before.until })).toMatchObject({
      total: 1,
    });
    const [stillPhysical] = await sql`
      SELECT event_id FROM sps_diagnostics.event
      WHERE source = ${source} AND event_id = ${nearExpiry.eventId}::uuid
    `;
    expect(stillPhysical.event_id).toBe(nearExpiry.eventId);
    expect(await store.purge()).toMatchObject({
      deleted: 1,
      oldestExpiredAgeMs: 0,
    });
    const [cleanup] = await sql`
      SELECT last_purge_at, deleted, oldest_expired_age_ms
      FROM sps_diagnostics.cleanup WHERE source = ${source}
    `;
    expect(new Date(cleanup.last_purge_at).toISOString()).toBe(expiry);
    expect(cleanup.deleted).toBe(1);
    expect(Number(cleanup.oldest_expired_age_ms)).toBe(0);
    const physical =
      await sql`SELECT event_id FROM sps_diagnostics.event WHERE source = ${source}`;
    expect(physical).toEqual([{ event_id: fresh.eventId }]);
    expect(
      await store.deliver({
        stream: "node",
        previousCursor: "1",
        cursor: "2",
        records: [nearExpiry],
      }),
    ).toMatchObject({ inserted: 0, applied: true });
    expect(await store.purge()).toMatchObject({ deleted: 0 });
    const foreign =
      await sql`SELECT event_id FROM sps_diagnostics.event WHERE source = ${otherSource}`;
    expect(foreign).toEqual([{ event_id: nearExpiry.eventId }]);
  });

  it("limits each purge run, resumes after a partial run and allows concurrent workers", async () => {
    const total = 5001;
    let cursor: string | undefined;
    for (let count = 0; count < total; count += 500) {
      const next = String(count);
      await store.deliver({
        stream: "node",
        previousCursor: cursor,
        cursor: next,
        records: Array.from({ length: Math.min(500, total - count) }, () =>
          event({ occurredAt: new Date(now - RETENTION_MS + 1).toISOString() }),
        ),
      });
      cursor = next;
    }
    now += 1000;
    expect((await store.events({ period })).events).toEqual([]);
    const first = await store.purge();
    expect(first.deleted).toBeGreaterThan(0);
    expect(first.deleted).toBeLessThanOrEqual(5000);
    expect(first.oldestExpiredAgeMs).toBeGreaterThan(0);
    const [remaining] =
      await sql`SELECT count(*) AS count FROM sps_diagnostics.event WHERE source = ${source}`;
    expect(Number(remaining.count)).toBe(total - first.deleted);
    const workers = await Promise.all([store.purge(), store.purge()]);
    expect(
      workers.reduce(
        (deleted, result) => deleted + result.deleted,
        first.deleted,
      ),
    ).toBe(total);
    const rows =
      await sql`SELECT event_id FROM sps_diagnostics.event WHERE source = ${source}`;
    expect(rows).toEqual([]);
  }, 60000);
});
