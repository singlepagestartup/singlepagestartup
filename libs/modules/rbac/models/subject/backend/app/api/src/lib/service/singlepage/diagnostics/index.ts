import { getPostgresClient } from "@sps/shared-backend-database-config";
import {
  DiagnosticsStore,
  InvalidDiagnosticsQuery,
} from "@sps/providers-db/diagnostics";
import {
  diagnosticIdSchema,
  parseDiagnosticQuery,
} from "@sps/rbac/models/subject/sdk/model";
import { HTTPException } from "hono/http-exception";

type Store = Pick<DiagnosticsStore, "events" | "summary" | "detail">;

function invalidQuery() {
  return new HTTPException(400, {
    message: "Validation error. Invalid diagnostics query",
  });
}

function parseQuery(params: URLSearchParams) {
  const query = parseDiagnosticQuery(params);
  if (!query) {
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
      if (error instanceof InvalidDiagnosticsQuery) {
        throw invalidQuery();
      }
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
    const id = diagnosticIdSchema.safeParse(eventId);
    if (!id.success || params.size) {
      throw invalidQuery();
    }
    const detail = await this.read((store) => store.detail(id.data));
    if (!detail) {
      throw new HTTPException(404, {
        message: "Not Found error. Diagnostic event unavailable",
      });
    }
    return detail;
  }
}
