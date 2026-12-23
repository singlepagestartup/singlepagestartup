import type { Sql, TransactionSql } from "postgres";
import {
  diagnosticSummary,
  diagnosticValues,
  matchesDiagnosticValue,
  type DiagnosticSelection,
  type IDiagnosticDetail,
  type IDiagnosticEvent,
  type IDiagnosticPage,
  type IDiagnosticQuery,
  type IDiagnosticRow,
  type IDiagnosticSummary,
} from "@sps/shared-utils/diagnostics";
import {
  asIso,
  encodeCursor,
  eventProjection,
  FILTERS,
  InvalidDiagnosticsQuery,
  isDiagnosticUuid,
  nextExpiry,
  queryContext,
  RETENTION_MS,
  toRow,
  type DiagnosticFilter,
  type IEventRow,
  type IQueryContext,
} from "./utils";

export { InvalidDiagnosticsQuery } from "./utils";

interface IDelivery {
  stream: string;
  previousCursor?: string;
  cursor: string;
  records: IDiagnosticEvent[];
  coverageGap?: boolean;
}

interface IDeliveryResult {
  cursor?: string;
  inserted: number;
  applied: boolean;
}

interface IEventDetailRow extends IEventRow {
  record: IDiagnosticEvent;
  request_id: string | null;
  subject_id: string | null;
}

export interface IDiagnosticsCleanup {
  lastPurgeAt: string;
  deleted: number;
  oldestExpiredAgeMs: number;
}

function filterValue(tx: TransactionSql, filter: DiagnosticFilter) {
  switch (filter) {
    case "status":
      return tx`coalesce(status::text, 'none')`;
    case "route":
      return tx`coalesce(method || ' ' || route, 'none')`;
    case "event":
      return tx`event`;
    case "summary":
      return tx`summary`;
  }
}

function selectionPredicate(
  tx: TransactionSql,
  column: ReturnType<typeof filterValue>,
  selection: DiagnosticSelection,
) {
  const match = tx`${column} = ANY(${diagnosticValues(selection)}::text[])`;
  return Array.isArray(selection) ? tx`AND ${match}` : tx`AND NOT (${match})`;
}

function filterWhere(
  tx: TransactionSql,
  context: IQueryContext,
  options: { wholePeriod?: boolean; unfiltered?: boolean } = {},
) {
  const {
    source,
    cutoff,
    until,
    start,
    binWidth,
    binCount,
    bin,
    query,
    scope,
    filters,
  } = context;
  const selectedBin = options.wholePeriod ? undefined : bin;
  const rangeStart = new Date(
    start + (selectedBin ?? 0) * binWidth,
  ).toISOString();
  const rangeEnd =
    selectedBin === undefined
      ? until
      : new Date(start + (selectedBin + 1) * binWidth).toISOString();
  const exclusiveEnd = selectedBin !== undefined && selectedBin < binCount - 1;
  let search = tx``;
  if (query !== undefined) {
    if (scope === "requestId") {
      search = tx`AND request_id = ${query}::uuid`;
    } else if (scope === "subjectId") {
      search = tx`AND subject_id = ${query}::uuid`;
    } else {
      search = tx`AND (request_id = ${query}::uuid OR subject_id = ${query}::uuid)`;
    }
  }
  const column = (filter: DiagnosticFilter) => {
    const values = filters[filter];
    return options.unfiltered || values === undefined
      ? tx``
      : selectionPredicate(tx, filterValue(tx, filter), values);
  };
  return tx`
    source = ${source}
    AND occurred_at > ${cutoff}::timestamptz
    AND occurred_at >= ${rangeStart}::timestamptz
    AND occurred_at ${exclusiveEnd ? tx`<` : tx`<=`} ${rangeEnd}::timestamptz
    ${search}
    ${column("status")}
    ${column("route")}
    ${column("event")}
    ${column("summary")}
  `;
}

function listColumns(tx: TransactionSql) {
  return tx`event_id, occurred_at, event, method, route, status, summary`;
}

/** Every operation is bound to the server's installation and environment.
 * The technical index has no domain repository, consistency or snapshot hooks. */
export class DiagnosticsStore {
  constructor(
    readonly source: string,
    readonly sql: Sql,
    private readonly clock: () => Date = () => new Date(),
  ) {
    if (
      typeof source !== "string" ||
      source.length === 0 ||
      source.length > 256 ||
      source.trim() !== source ||
      /[\r\n]/.test(source)
    ) {
      throw new Error("Missing or invalid diagnostics source configuration");
    }
  }

  async checkpoint(stream: string): Promise<string | undefined> {
    const [row] = await this.sql`
      SELECT cursor FROM sps_diagnostics.delivery
      WHERE source = ${this.source} AND stream = ${stream}
    `;
    return row?.cursor ?? undefined;
  }

  /** Commit the delivered batch and its checkpoint together. A stale
   * collector cannot move a checkpoint back after another collector resumed. */
  async deliver(input: IDelivery): Promise<IDeliveryResult> {
    const {
      stream,
      previousCursor,
      cursor,
      records,
      coverageGap = false,
    } = input;
    if (
      !stream ||
      stream.length > 1024 ||
      !cursor ||
      cursor.length > 16384 ||
      records.length > 500
    ) {
      throw new Error("Invalid diagnostics delivery");
    }
    return this.sql.begin(async (tx) => {
      await tx`SET LOCAL statement_timeout = '5s'`;
      if (previousCursor === undefined) {
        const startedAt = this.clock().toISOString();
        await tx`
          INSERT INTO sps_diagnostics.delivery (source, stream, started_at, last_delivery_at)
          VALUES (${this.source}, ${stream}, ${startedAt}, ${startedAt})
          ON CONFLICT DO NOTHING
        `;
      }
      const [checkpoint] = await tx`
        SELECT cursor FROM sps_diagnostics.delivery
        WHERE source = ${this.source} AND stream = ${stream}
        FOR UPDATE
      `;
      const actual = checkpoint?.cursor ?? undefined;
      if (!checkpoint || previousCursor !== actual) {
        return { cursor: actual, inserted: 0, applied: false };
      }

      const now = this.clock();
      const deliveredAt = now.toISOString();
      const cutoff = new Date(now.getTime() - RETENTION_MS).toISOString();
      const batch = records.map((input) => {
        const record = eventProjection(input);
        return {
          source: this.source,
          event_id: record.eventId,
          occurred_at: record.occurredAt,
          event: record.event,
          method: record.method,
          route: record.route,
          status: record.status,
          request_id: record.requestId,
          subject_id: record.subjectId,
          summary: diagnosticSummary(record),
          record,
        };
      });
      let inserted = 0;
      if (batch.length) {
        const result = await tx`
          INSERT INTO sps_diagnostics.event (
            source, event_id, occurred_at, event, method, route, status,
            request_id, subject_id, summary, record
          )
          SELECT source, event_id, occurred_at, event, method, route, status,
            request_id, subject_id, summary, record
          FROM jsonb_to_recordset(${JSON.stringify(batch)}::text::jsonb) AS records(
            source text, event_id uuid, occurred_at timestamptz, event text,
            method text, route text, status integer, request_id uuid,
            subject_id uuid, summary text, record jsonb
          )
          WHERE occurred_at > ${cutoff}::timestamptz
          ON CONFLICT DO NOTHING
        `;
        inserted = result.count;
      }
      await tx`
        UPDATE sps_diagnostics.delivery
        SET cursor = ${cursor},
            last_delivery_at = ${deliveredAt},
            started_at = CASE WHEN ${coverageGap} THEN ${deliveredAt}::timestamptz ELSE started_at END,
            gap_at = CASE WHEN ${coverageGap} THEN ${deliveredAt}::timestamptz ELSE gap_at END
        WHERE source = ${this.source} AND stream = ${stream}
      `;
      return { cursor, inserted, applied: true };
    });
  }

  async events(query: IDiagnosticQuery): Promise<IDiagnosticPage> {
    const context = queryContext(this.source, this.clock(), query, "events");
    return this.sql.begin(
      "isolation level repeatable read read only",
      async (tx) => {
        await tx`SET LOCAL statement_timeout = '5s'`;
        const where = filterWhere(tx, context);
        const cursor =
          context.cursor?.kind === "events" ? context.cursor : undefined;
        const rows = await tx<IEventRow[]>`
        SELECT ${listColumns(tx)}
        FROM sps_diagnostics.event
        WHERE ${where}
        ${cursor ? tx`AND (occurred_at, event_id) < (${cursor.occurredAt}::timestamptz, ${cursor.id}::uuid)` : tx``}
        ORDER BY occurred_at DESC, event_id DESC
        LIMIT ${context.limit + 1}
      `;
        const page = rows.slice(0, context.limit).map(toRow);
        const last = page.at(-1);
        return {
          serverTime: context.serverTime,
          expiresAt: nextExpiry(rows.at(-1)?.occurred_at),
          until: context.until,
          events: page,
          nextCursor:
            last && rows.length > context.limit
              ? encodeCursor({
                  kind: "events",
                  fingerprint: context.fingerprint,
                  until: context.until,
                  occurredAt: last.occurredAt,
                  id: last.eventId,
                })
              : undefined,
        };
      },
    );
  }

  async detail(eventId: string): Promise<IDiagnosticDetail | undefined> {
    if (!isDiagnosticUuid(eventId)) {
      throw new InvalidDiagnosticsQuery();
    }
    const now = this.clock();
    const serverTime = now.toISOString();
    const cutoff = new Date(now.getTime() - RETENTION_MS).toISOString();
    return this.sql.begin(
      "isolation level repeatable read read only",
      async (tx) => {
        await tx`SET LOCAL statement_timeout = '5s'`;
        const window = tx`
        source = ${this.source}
        AND occurred_at > ${cutoff}::timestamptz
        AND occurred_at <= ${serverTime}::timestamptz
      `;
        const [event] = await tx<IEventDetailRow[]>`
        SELECT ${listColumns(tx)}, record, request_id, subject_id
        FROM sps_diagnostics.event
        WHERE ${window} AND event_id = ${eventId}::uuid
      `;
        if (!event) {
          return;
        }
        async function stats(
          column: "request_id" | "subject_id",
          id: string | null,
        ) {
          if (!id) {
            return { count: 0, oldest: null };
          }
          const [row] = await tx`
            SELECT count(*) AS count, min(occurred_at) AS oldest
            FROM sps_diagnostics.event WHERE ${window} AND ${tx(column)} = ${id}::uuid
          `;
          return { count: Number(row.count), oldest: row.oldest };
        }
        const requestStats = await stats("request_id", event.request_id);
        const subjectStats = await stats("subject_id", event.subject_id);
        const requestCount = requestStats.count;
        let relatedRows: IDiagnosticRow[] = [];
        if (event.request_id && requestCount > 1) {
          const related = await tx<IEventRow[]>`
            SELECT ${listColumns(tx)} FROM sps_diagnostics.event
            WHERE ${window} AND request_id = ${event.request_id}::uuid AND event_id <> ${eventId}::uuid
            ORDER BY occurred_at DESC, event_id DESC LIMIT 99
          `;
          relatedRows = [...related, event]
            .map(toRow)
            .sort(
              (a, b) =>
                b.occurredAt.localeCompare(a.occurredAt) ||
                b.eventId.localeCompare(a.eventId),
            );
        }
        return {
          serverTime,
          expiresAt: nextExpiry(
            event.occurred_at,
            requestStats.oldest,
            subjectStats.oldest,
          ),
          record: event.record,
          requestCount,
          subjectCount: subjectStats.count,
          related: relatedRows,
        };
      },
    );
  }

  async summary(query: IDiagnosticQuery): Promise<IDiagnosticSummary> {
    const context = queryContext(this.source, this.clock(), query, "summary");
    return this.sql.begin(
      "isolation level repeatable read read only",
      async (tx) => {
        await tx`SET LOCAL statement_timeout = '5s'`;
        // Read the wide event table once. Bin, route and self-excluding facet
        // counts all use the same compact, transaction-local groups.
        // Expiration can reduce a route's count between pages. Its most
        // recent timestamp stays fixed until the entire route expires.
        const cursor =
          context.cursor?.kind === "summary" ? context.cursor : undefined;
        const predicate = (omit?: DiagnosticFilter, wholePeriod = false) => {
          const column = (key: DiagnosticFilter) => {
            const values = context.filters[key];
            return key === omit || values === undefined
              ? tx``
              : selectionPredicate(tx, tx`${tx(key)}`, values);
          };
          return tx`TRUE ${wholePeriod || context.bin === undefined ? tx`` : tx`AND bin=${context.bin}`}
            ${column("status")} ${column("event")} ${column("route")} ${column("summary")}`;
        };
        function options(key: DiagnosticFilter) {
          const selected = diagnosticValues(context.filters[key]);
          return tx`(
            WITH counts AS (
              SELECT ${tx(key)} AS value,sum(n)::bigint AS count, min(first_at) as oldest
              FROM groups WHERE ${predicate(key)} GROUP BY 1
            ), choices AS (
              SELECT * FROM counts
              UNION ALL
              SELECT choice.value,0::bigint,NULL::timestamptz
              FROM unnest(${selected}::text[]) AS choice(value)
              WHERE NOT EXISTS(SELECT 1 FROM counts WHERE counts.value=choice.value)
            )
            SELECT jsonb_agg(opt) FROM (
              SELECT value,count,min(oldest) OVER () AS oldest FROM choices
              ORDER BY (value=ANY(${selected}::text[])) DESC,count DESC,value ASC
              LIMIT 100
            ) opt
          )`;
        }
        const [stats] = await tx`
        WITH groups AS MATERIALIZED (
          SELECT least(${context.binCount - 1},floor(extract(epoch FROM (
            occurred_at-${new Date(context.start).toISOString()}::timestamptz
          ))/${context.binWidth / 1000})::int) AS bin,
            ${filterValue(tx, "status")} AS status,${filterValue(tx, "route")} AS route,event,summary,
            count(*) AS n,min(occurred_at) AS first_at,max(occurred_at) AS last_at
          FROM sps_diagnostics.event WHERE ${filterWhere(tx, context, { wholePeriod: true, unfiltered: true })}
          GROUP BY 1,2,3,4,5
        )
        SELECT (
          SELECT jsonb_agg(b) FROM (
            SELECT bin,
              sum(n) FILTER (WHERE status LIKE '5%') AS server,
              sum(n) FILTER (WHERE status LIKE '4%') AS client,
              sum(n) FILTER (WHERE status NOT LIKE '5%' AND status NOT LIKE '4%') AS other,
              min(first_at) AS oldest
            FROM groups WHERE ${predicate(undefined, true)} GROUP BY bin
          ) b
        ) AS bins,
        ${options("status")} AS status, ${options("event")} AS event,
        ${options("summary")} AS summary, ${options("route")} AS route,
        (
          SELECT jsonb_agg(r) FROM (
            SELECT route,sum(n)::bigint AS count,max(last_at) AS last
            FROM groups WHERE ${predicate()} GROUP BY route
            ${cursor ? tx`HAVING max(last_at)<${cursor.last}::timestamptz OR (max(last_at)=${cursor.last}::timestamptz AND route COLLATE "C">${cursor.route})` : tx``}
            ORDER BY last DESC,route COLLATE "C" ASC LIMIT ${context.limit + 1}
          ) r
        ) AS routes
        `;
        const chart: {
          bin: number;
          server: number;
          client: number;
          other: number;
          oldest: string;
        }[] = stats.bins ?? [];
        const bins = Array.from({ length: context.binCount }, (_, index) => {
          const row = chart.find((entry) => Number(entry.bin) === index);
          return {
            start: new Date(
              context.start + index * context.binWidth,
            ).toISOString(),
            end: new Date(
              context.start + (index + 1) * context.binWidth,
            ).toISOString(),
            server: Number(row?.server ?? 0),
            client: Number(row?.client ?? 0),
            other: Number(row?.other ?? 0),
          };
        });
        const total = (
          context.bin === undefined ? bins : [bins[context.bin]]
        ).reduce(
          (count, row) => count + row.server + row.client + row.other,
          0,
        );

        const facets = {} as IDiagnosticSummary["facets"];
        const oldest = chart.map((entry) => entry.oldest);
        for (const key of FILTERS) {
          const values: { value: string; count: number; oldest: string }[] =
            stats[key] ?? [];
          facets[key] = values.map(({ value, count }) => ({ value, count }));
          if (values[0]?.oldest) {
            oldest.push(values[0].oldest);
          }
        }
        const routeRows: IDiagnosticSummary["routes"] = stats.routes ?? [];
        const routes = routeRows
          .slice(0, context.limit)
          .map((row) => ({ ...row, last: new Date(row.last).toISOString() }));
        const last = routes.at(-1);
        // A busy installation can lose an event every second. Send only
        // numeric changes to already visible counters, never IDs or records.
        const expiresAt = nextExpiry(...oldest);
        let aging: IDiagnosticSummary["aging"];
        const horizon = Date.parse(context.serverTime) + 60_000;
        if (expiresAt && Date.parse(expiresAt) <= horizon) {
          const expiring = await tx`
            SELECT occurred_at, ${filterValue(tx, "status")} AS status,
              ${filterValue(tx, "route")} AS route, event,summary
            FROM sps_diagnostics.event
            WHERE ${filterWhere(tx, context, { wholePeriod: true, unfiltered: true })}
              AND occurred_at <= ${new Date(horizon - RETENTION_MS).toISOString()}::timestamptz
            ORDER BY occurred_at,event_id LIMIT 301
          `;
          const refreshAt = Math.min(
            horizon,
            expiring[300]
              ? new Date(expiring[300].occurred_at).getTime() + RETENTION_MS
              : horizon,
          );
          const changes: NonNullable<typeof aging>["changes"] = [];
          for (const row of expiring) {
            const occurred = new Date(row.occurred_at).getTime();
            const at = occurred + RETENTION_MS;
            if (at >= refreshAt) {
              break;
            }
            const bin = Math.min(
              context.binCount - 1,
              Math.floor((occurred - context.start) / context.binWidth),
            );
            const matchesBin = context.bin === undefined || context.bin === bin;
            const failing = FILTERS.filter(
              (key) => !matchesDiagnosticValue(context.filters[key], row[key]),
            );
            const indices: Partial<Record<DiagnosticFilter, number>> = {};
            if (matchesBin) {
              for (const key of FILTERS) {
                if (failing.some((other) => other !== key)) {
                  continue;
                }
                const i = facets[key].findIndex((x) => x.value === row[key]);
                if (i !== -1) {
                  indices[key] = i;
                }
              }
            }
            if (failing.length && Object.keys(indices).length === 0) {
              continue;
            }
            const route =
              matchesBin && !failing.length
                ? routes.findIndex((item) => item.route === row.route)
                : -1;
            let group: "server" | "client" | "other" = "other";
            if (row.status.startsWith("5")) {
              group = "server";
            } else if (row.status.startsWith("4")) {
              group = "client";
            }
            changes.push({
              at,
              indices,
              route: route < 0 ? undefined : route,
              bucket: failing.length
                ? undefined
                : {
                    bin,
                    group,
                    selected: matchesBin,
                  },
            });
          }
          if (changes.length) {
            aging = { refreshAt, changes };
          }
        }
        // The latest heartbeat describes the index as a whole; it does not
        // establish health for each node in the deployment.
        const [delivery] = await tx`
        SELECT max(started_at) AS started_at, max(last_delivery_at) AS last_delivery_at, max(gap_at) AS gap_at
        FROM sps_diagnostics.delivery WHERE source = ${this.source} AND cursor IS NOT NULL
      `;
        return {
          serverTime: context.serverTime,
          expiresAt,
          aging,
          until: context.until,
          startedAt: asIso(delivery.started_at),
          lastDeliveryAt: asIso(delivery.last_delivery_at),
          gapAt: asIso(delivery.gap_at),
          total,
          bins,
          facets,
          routes,
          nextCursor:
            last && routeRows.length > context.limit
              ? encodeCursor({
                  kind: "summary",
                  fingerprint: context.fingerprint,
                  until: context.until,
                  route: last.route,
                  last: last.last,
                })
              : undefined,
        };
      },
    );
  }

  /** Cleanup only this installation. Each batch commits independently so a
   * stopped worker or a competing purge can resume the remaining work. */
  async purge(): Promise<IDiagnosticsCleanup> {
    const cutoff = new Date(
      this.clock().getTime() - RETENTION_MS,
    ).toISOString();
    const started = performance.now();
    let deleted = 0;
    for (
      let batch = 0;
      batch < 10 && performance.now() - started < 5000;
      batch++
    ) {
      const count = await this.sql.begin(async (tx) => {
        await tx`SET LOCAL statement_timeout = '5s'`;
        const result = await tx`
          WITH due AS (
            SELECT event_id FROM sps_diagnostics.event
            WHERE source = ${this.source} AND occurred_at <= ${cutoff}::timestamptz
            ORDER BY occurred_at, event_id
            LIMIT 500 FOR UPDATE SKIP LOCKED
          )
          DELETE FROM sps_diagnostics.event AS event
          USING due
          WHERE event.source = ${this.source} AND event.event_id = due.event_id
        `;
        return result.count;
      });
      deleted += count;
      if (count < 500) {
        break;
      }
    }
    return this.sql.begin(async (tx) => {
      await tx`SET LOCAL statement_timeout = '5s'`;
      const now = this.clock();
      const lastPurgeAt = now.toISOString();
      const currentCutoff = new Date(
        now.getTime() - RETENTION_MS,
      ).toISOString();
      const [oldest] = await tx`
        SELECT occurred_at FROM sps_diagnostics.event
        WHERE source = ${this.source} AND occurred_at <= ${currentCutoff}::timestamptz
        ORDER BY occurred_at, event_id LIMIT 1
      `;
      const oldestExpiredAgeMs = oldest
        ? Math.max(
            0,
            now.getTime() -
              RETENTION_MS -
              new Date(oldest.occurred_at).getTime(),
          )
        : 0;
      await tx`
        INSERT INTO sps_diagnostics.cleanup AS cleanup (
          source, last_purge_at, deleted, oldest_expired_age_ms
        ) VALUES (${this.source}, ${lastPurgeAt}, ${deleted}, ${oldestExpiredAgeMs})
        ON CONFLICT (source) DO UPDATE SET
          last_purge_at = excluded.last_purge_at,
          deleted = excluded.deleted,
          oldest_expired_age_ms = excluded.oldest_expired_age_ms
        WHERE cleanup.last_purge_at <= excluded.last_purge_at
      `;
      return { lastPurgeAt, deleted, oldestExpiredAgeMs };
    });
  }
}
