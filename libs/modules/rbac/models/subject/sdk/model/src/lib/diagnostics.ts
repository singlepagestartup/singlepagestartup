import { type IDiagnosticQuery, UUID_VALUE_REGEX } from "@sps/shared-utils";
import { z } from "zod";

export const diagnosticIdSchema = z
  .string()
  .regex(UUID_VALUE_REGEX)
  .toLowerCase();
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
function selection(item: z.ZodString) {
  const list = z.array(item).max(100);
  return values
    .pipe(z.union([list, z.strictObject({ exclude: list })]))
    .optional();
}
const labels = selection(z.string().min(1).max(1024));
const querySchema = z.strictObject({
  period: z.enum(["hour", "day", "retention"]).optional(),
  query: diagnosticIdSchema.optional(),
  scope: z.enum(["requestId", "subjectId", "both"]).optional(),
  status: selection(z.string().regex(/^(?:[1-5]\d{2}|none)$/)),
  route: labels,
  event: labels,
  summary: labels,
  until: z.iso.datetime({ offset: true }).optional(),
  bin: integer.pipe(z.int().min(0).max(29)).optional(),
  cursor: z.string().min(1).max(4096).optional(),
  limit: integer.pipe(z.int().min(1).max(100)).optional(),
});

export function parseDiagnosticQuery(
  params: URLSearchParams,
): IDiagnosticQuery | undefined {
  const entries = Array.from(params.entries());
  if (new Set(entries.map(([name]) => name)).size !== entries.length) {
    return undefined;
  }
  const parsed = querySchema.safeParse(Object.fromEntries(entries));
  if (!parsed.success) {
    return undefined;
  }
  const query = {
    ...parsed.data,
    period: parsed.data.period ?? (parsed.data.query ? "retention" : "hour"),
  };
  const bins = { hour: 30, day: 24, retention: 28 } as const;
  if (
    (query.bin !== undefined && query.bin >= bins[query.period]) ||
    (query.cursor !== undefined && !query.until)
  ) {
    return undefined;
  }
  return query;
}

export function diagnosticSearchParams(query: IDiagnosticQuery) {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined) {
      search.set(
        key,
        typeof value === "object" ? JSON.stringify(value) : String(value),
      );
    }
  }
  return search;
}
