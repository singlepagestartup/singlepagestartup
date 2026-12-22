import { getPostgresClient } from "@sps/shared-backend-database-config";
import {
  DiagnosticsStore,
  InvalidDiagnosticsQuery,
} from "@sps/providers-db/diagnostics";
import { type IDiagnosticQuery, UUID_VALUE_REGEX } from "@sps/shared-utils";
import { HTTPException } from "hono/http-exception";
import { z } from "zod";

const uuid = z.string().regex(UUID_VALUE_REGEX).toLowerCase();
const integer = z.string().regex(/^\d+$/).transform(Number);
const values = z
  .string()
  .max(105000)
  .transform((value, ctx) => {
    try {
      return JSON.parse(value) as unknown;
    } catch {
      ctx.addIssue({ code: "custom", message: "Invalid filter" });
      return z.NEVER;
    }
  });
const labels = z.array(z.string().min(1).max(1024)).max(100);
const querySchema = z.strictObject({
  period: z.enum(["hour", "day", "retention"]).optional(),
  query: uuid.optional(),
  scope: z.enum(["requestId", "subjectId", "both"]).optional(),
  status: values
    .pipe(z.array(z.string().regex(/^(?:[1-5]\d{2}|none)$/)).max(100))
    .optional(),
  route: values.pipe(labels).optional(),
  event: values.pipe(labels).optional(),
  summary: values.pipe(labels).optional(),
  until: z.iso.datetime({ offset: true }).optional(),
  bin: integer.pipe(z.int().min(0).max(29)).optional(),
  cursor: z.string().min(1).max(4096).optional(),
  limit: integer.pipe(z.int().min(1).max(100)).optional(),
});

type Store = Pick<DiagnosticsStore, "events" | "summary" | "detail">;

function invalidQuery() {
  return new HTTPException(400, {
    message: "Validation error. Invalid diagnostics query",
  });
}

function parseQuery(params: URLSearchParams): IDiagnosticQuery {
  const entries = Array.from(params.entries());
  if (new Set(entries.map(([name]) => name)).size !== entries.length) {
    throw invalidQuery();
  }
  const parsed = querySchema.safeParse(Object.fromEntries(entries));
  if (!parsed.success) throw invalidQuery();
  const query = {
    ...parsed.data,
    period: parsed.data.period ?? (parsed.data.query ? "retention" : "hour"),
  };
  const bins = { hour: 30, day: 24, retention: 28 } as const;
  if (
    (query.bin !== undefined && query.bin >= bins[query.period]) ||
    (query.cursor !== undefined && !query.until)
  ) {
    throw invalidQuery();
  }
  return query;
}

export class Service {
  constructor(
    private readonly store: () => Store = () =>
      new DiagnosticsStore(
        process.env.SPS_DIAGNOSTICS_SOURCE ?? "",
        getPostgresClient(),
      ),
  ) {}

  private async read<T>(operation: (store: Store) => Promise<T>): Promise<T> {
    try {
      return await operation(this.store());
    } catch (error) {
      if (error instanceof InvalidDiagnosticsQuery) throw invalidQuery();
      // The store may fail while connecting or reading. Keep connection
      // details and database errors within the service boundary.
      throw new HTTPException(503, {
        message: "Internal error. Diagnostics source unavailable",
      });
    }
  }

  async events(params: URLSearchParams) {
    const query = parseQuery(params);
    return this.read((store) => store.events(query));
  }

  async summary(params: URLSearchParams) {
    const query = parseQuery(params);
    return this.read((store) => store.summary(query));
  }

  async detail(eventId: string, params: URLSearchParams) {
    const id = uuid.safeParse(eventId);
    if (!id.success || params.size) throw invalidQuery();
    const detail = await this.read((store) => store.detail(id.data));
    if (!detail) {
      throw new HTTPException(404, {
        message: "Not Found error. Diagnostic event unavailable",
      });
    }
    return detail;
  }
}
