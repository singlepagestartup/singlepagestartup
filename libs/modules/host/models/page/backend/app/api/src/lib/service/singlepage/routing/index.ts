import QueryString from "qs";
import { factory } from "@sps/shared-frontend-server-api";
import { api as roleApi } from "@sps/rbac/models/role/sdk/server";
import { api as socialProfileApi } from "@sps/social/models/profile/sdk/server";
import {
  API_SERVICE_URL,
  isSeoIndexablePage,
  RBAC_SECRET_KEY,
  responsePipe,
  SEO_SITEMAP_MAX_CANDIDATES,
  UUID_VALUE_REGEX,
} from "@sps/shared-utils";
import type {
  FindServiceProps,
  IAppAssembly,
  IContentModel,
  IContentSdk,
  IResourceDescription,
} from "@sps/shared-backend-api";

export interface IRouteRecord {
  id: string;
  [field: string]: unknown;
}
export interface IRouteSource {
  name: string;
  route: string;
  resource: IResourceDescription;
}
export interface IRouteRelation {
  source: string;
  sourceKey: string;
  target: string;
  targetKey: string;
}

export type RouteSourceProvider = () => IRouteSource[];

export const authorRouteParam = "social.profiles.id";

const authorRequestOptions = {
  cache: "no-store",
  credentials: "omit",
  redirect: "error",
  headers: { "Cache-Control": "no-store", "X-SPS-Consistency": "1" },
} as const;

interface IRouteSourceConfiguration {
  provider?: RouteSourceProvider;
}

function createRouteSourceConfiguration(): IRouteSourceConfiguration {
  return {};
}

export function configurePageRouteSources(
  assembly: IAppAssembly,
  provider: RouteSourceProvider,
): void {
  assembly.getOrCreate(createRouteSourceConfiguration).provider = provider;
}

export function getPageRouteSourceProvider(assembly: IAppAssembly) {
  return assembly.getOrCreate(createRouteSourceConfiguration).provider;
}

/** Registered API contracts describe URL sources; publication belongs to Page. */
export class Service {
  private resolvedSources?: Map<string, IRouteSource>;

  constructor(
    private readonly routeSources: IRouteSource[] | RouteSourceProvider = [],
  ) {}

  private get sources() {
    if (!this.resolvedSources) {
      const sources =
        typeof this.routeSources === "function"
          ? this.routeSources()
          : this.routeSources;
      this.resolvedSources = new Map(
        sources.map((source) => [source.name, source]),
      );
    }
    return this.resolvedSources;
  }

  usesPublicAuthorRoute(page: { url: string; variant: string }) {
    return (
      isSeoIndexablePage(page) &&
      page.url.split("/").includes(`[${authorRouteParam}]`)
    );
  }

  async publicAuthor(id: string) {
    if (!UUID_VALUE_REGEX.test(id) || !this.sources.has("social.profiles")) {
      return null;
    }
    return socialProfileApi.authorFindById({
      id: id.toLowerCase(),
      options: authorRequestOptions,
    });
  }

  async publicAuthorIds(): Promise<string[]> {
    if (!this.sources.has("social.profiles")) return [];

    const ids: string[] = [];
    const limit = 100;
    for (let after: string | undefined; ;) {
      const authors = await socialProfileApi.authorFind({
        params: { after, limit },
        options: authorRequestOptions,
      });
      for (const { id } of authors) {
        if (after && id <= after) {
          throw new Error("Public authors are out of ID order");
        }
        ids.push(id);
        after = id;
      }
      if (ids.length > SEO_SITEMAP_MAX_CANDIDATES) {
        throw new Error(
          "Validation error. Route enumeration exceeds the URL limit",
        );
      }
      if (authors.length < limit) return ids;
    }
  }

  relation(name: string, source: string): IRouteRelation {
    const definition = this.sources.get(name);
    if (!definition)
      throw new Error("Validation error. Unknown route relation");
    const references = definition.resource.references.map((reference) => {
      const target = [...this.sources.values()].find(
        (entry) => entry.resource.table === reference.table,
      );
      return { target: target?.name, field: reference.column };
    });
    const left = references.filter((reference) => reference.target === source);
    const right = references.filter((reference) => reference.target !== source);
    if (
      references.length !== 2 ||
      left.length !== 1 ||
      right.length !== 1 ||
      !left[0].field ||
      !right[0].field ||
      !right[0].target
    )
      throw new Error("Validation error. Ambiguous route relation");
    return {
      source,
      sourceKey: left[0].field,
      target: right[0].target,
      targetKey: right[0].field,
    };
  }

  async find(
    name: string,
    params: FindServiceProps["params"] = {},
    signal?: AbortSignal,
  ): Promise<IRouteRecord[]> {
    const source = this.sources.get(name);
    if (!source) throw new Error("Validation error. Unknown route source");
    const query = QueryString.stringify(params, { encodeValuesOnly: true });
    const res = await fetch(API_SERVICE_URL + source.route + "?" + query, {
      headers: { "Cache-Control": "no-store", "X-SPS-Consistency": "1" },
      signal,
    });
    const payload = await responsePipe<{ data: IRouteRecord[] }>({ res });
    if (!Array.isArray(payload?.data))
      throw new Error("Route source unavailable");
    return payload.data;
  }

  async findById(
    name: string,
    id: string,
    signal?: AbortSignal,
  ): Promise<IRouteRecord | undefined> {
    const source = this.sources.get(name);
    if (!source) throw new Error("Validation error. Unknown route source");
    try {
      return await factory<IRouteRecord>({
        host: API_SERVICE_URL,
        route: source.route,
      }).findById({
        id: encodeURIComponent(id),
        options: {
          headers: { "Cache-Control": "no-store", "X-SPS-Consistency": "1" },
          signal,
        },
      });
    } catch (error) {
      if (
        error &&
        typeof error === "object" &&
        "status" in error &&
        error.status === 404
      )
        return undefined;
      throw error;
    }
  }

  async resolve(
    name: string,
    column: string,
    value: string,
  ): Promise<IRouteRecord[]> {
    if (column === "id") {
      const record = await this.findById(name, value);
      return record ? [record] : [];
    }
    try {
      return await this.find(name, {
        filters: { and: [{ column, method: "eq", value }] },
        limit: 2,
      });
    } catch (error) {
      if (
        !error ||
        typeof error !== "object" ||
        !("status" in error) ||
        ![401, 403].includes(Number(error.status))
      )
        throw error;
      const records = await this.exactPublicRecords(name);

      return records.filter((record) => String(record[column]) === value);
    }
  }

  private async readableRecords(
    name: string,
    ids: string[],
  ): Promise<IRouteRecord[]> {
    if (ids.length > SEO_SITEMAP_MAX_CANDIDATES)
      throw new Error(
        "Validation error. Route enumeration exceeds the URL limit",
      );
    const records: IRouteRecord[] = [];
    for (let offset = 0; offset < ids.length; offset += 100) {
      const batch = await Promise.all(
        ids.slice(offset, offset + 100).map(async (id) => {
          try {
            return await this.findById(name, id);
          } catch (error) {
            if (
              error &&
              typeof error === "object" &&
              "status" in error &&
              [401, 403].includes(Number(error.status))
            )
              return undefined;
            throw error;
          }
        }),
      );
      records.push(
        ...batch.filter((record): record is IRouteRecord => !!record),
      );
    }
    return records;
  }

  private async exactPublicIds(
    name: string,
    signal?: AbortSignal,
  ): Promise<string[]> {
    const source = this.sources.get(name);
    if (!source) throw new Error("Validation error. Unknown route source");
    if (!RBAC_SECRET_KEY) {
      throw new Error(
        "Configuration error. Public resource discovery requires a service credential",
      );
    }
    return roleApi.publicResourceIds({
      params: { resource: source.route },
      options: {
        headers: { "X-RBAC-SECRET-KEY": RBAC_SECRET_KEY },
        redirect: "error",
        signal,
      },
    });
  }

  private async exactPublicRecords(name: string): Promise<IRouteRecord[]> {
    const ids = await this.exactPublicIds(name);
    return this.readableRecords(name, ids);
  }

  async *searchRecords(props: {
    name: string;
    after?: string;
    signal: AbortSignal;
    exactIds: Map<string, Promise<string[]>>;
    read?: IContentModel["search"];
  }): AsyncGenerator<{ id: string; record?: IRouteRecord }> {
    const { name, signal, exactIds, read } = props;
    let after = props.after;
    const batchSize = 32;
    while (read || !exactIds.has(name)) {
      signal.throwIfAborted();
      let records: readonly IRouteRecord[];
      try {
        if (read) {
          records = await read({ after, limit: batchSize, signal });
        } else {
          records = await this.find(
            name,
            {
              ...(after && {
                filters: {
                  and: [{ column: "id", method: "gt", value: after }],
                },
              }),
              orderBy: { and: [{ column: "id", method: "asc" }] },
              limit: batchSize,
            },
            signal,
          );
        }
      } catch (error) {
        if (
          read ||
          !error ||
          typeof error !== "object" ||
          !("status" in error) ||
          ![401, 403].includes(Number(error.status))
        ) {
          throw error;
        }
        exactIds.set(
          name,
          this.exactPublicIds(name, signal).then((ids) =>
            [...new Set(ids.map((id) => id.toLowerCase()))].sort(),
          ),
        );
        break;
      }

      for (const record of records) {
        if (after && record.id <= after) {
          throw new Error("Page search route records are out of ID order");
        }
        after = record.id;
        yield { id: record.id, record };
      }
      if (records.length < batchSize) {
        return;
      }
    }

    const ids = await exactIds.get(name);
    for (const id of ids ?? []) {
      if (after && id <= after) {
        continue;
      }
      signal.throwIfAborted();
      const record = await this.searchRecord(name, id, signal, {
        exactOnly: true,
      });
      yield { id, record };
    }
  }

  async searchRecord(
    name: string,
    id: string,
    signal: AbortSignal,
    options: { exactOnly?: boolean; read?: IContentSdk["findById"] } = {},
  ) {
    try {
      if (options.read) {
        const row = await options.read({
          id,
          options: {
            cache: "no-store",
            credentials: "omit",
            redirect: "error",
            headers: { "Cache-Control": "no-store", "X-SPS-Consistency": "1" },
            signal,
          },
        });
        if (row && typeof row === "object" && "id" in row && row.id === id) {
          return row as IRouteRecord;
        }
        return undefined;
      }
      if (!options.exactOnly) {
        const [record] = await this.find(
          name,
          {
            filters: { and: [{ column: "id", method: "eq", value: id }] },
            limit: 1,
          },
          signal,
        );
        return record;
      }
    } catch (error) {
      if (
        !error ||
        typeof error !== "object" ||
        !("status" in error) ||
        ![401, 403, 404].includes(Number(error.status))
      ) {
        throw error;
      }
      if (options.read) {
        return undefined;
      }
    }

    try {
      return await this.findById(name, id, signal);
    } catch (error) {
      if (
        error &&
        typeof error === "object" &&
        "status" in error &&
        [401, 403].includes(Number(error.status))
      ) {
        return undefined;
      }
      throw error;
    }
  }

  async enumerate(name: string, column?: string): Promise<IRouteRecord[]> {
    let records: IRouteRecord[];
    try {
      records = await this.all(name);
    } catch (error) {
      if (
        !error ||
        typeof error !== "object" ||
        !("status" in error) ||
        ![401, 403].includes(Number(error.status))
      )
        throw error;
      return this.exactPublicRecords(name);
    }
    return column === "id"
      ? this.readableRecords(
          name,
          records.map(({ id }) => id),
        )
      : records;
  }

  async all(
    name: string,
    params: FindServiceProps["params"] = {},
  ): Promise<IRouteRecord[]> {
    const source = this.sources.get(name);
    if (!source) throw new Error("Validation error. Unknown route source");
    const columns = source.resource.columns;
    const orderBy = params.orderBy || {
      and: [
        ...(columns.includes("orderIndex")
          ? [{ column: "orderIndex", method: "asc" as const }]
          : []),
        { column: "id", method: "asc" as const },
      ],
    };
    const result: IRouteRecord[] = [];
    for (let offset = 0; ; offset += 100) {
      const batch = await this.find(name, {
        ...params,
        orderBy,
        offset,
        limit: 100,
      });
      result.push(...batch);
      if (result.length > SEO_SITEMAP_MAX_CANDIDATES)
        throw new Error(
          "Validation error. Route enumeration exceeds the URL limit",
        );
      if (batch.length < 100) return result;
    }
  }
}
