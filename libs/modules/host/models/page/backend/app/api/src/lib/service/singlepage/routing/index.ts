import {
  primaryStoreParams,
  selectPrimaryStore,
} from "@sps/ecommerce/models/store/sdk/model";
import { isOpenStandaloneStoreOffer } from "@sps/ecommerce/relations/stores-to-products/sdk/model";
import { factory } from "@sps/shared-frontend-server-api";
import { api as rbacModuleRoleApi } from "@sps/rbac/models/role/sdk/server";
import { api as socialModuleProfileApi } from "@sps/social/models/profile/sdk/server";
import {
  API_SERVICE_URL,
  isSeoIndexablePage,
  RBAC_SECRET_KEY,
  REACT_QUERY_MAX_CONCURRENT_QUERIES,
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
export function isIndexableRouteRecord(
  record: IRouteRecord,
  serviceIds?: ReadonlySet<string>,
) {
  if (serviceIds) {
    return (
      record.kind === "service" &&
      record.variant === "default" &&
      serviceIds.has(record.id)
    );
  }
  return isSeoIndexablePage({
    variant: typeof record.variant === "string" ? record.variant : undefined,
  });
}
export interface IRouteSource {
  name: string;
  route: string;
  resource: IResourceDescription;
  publicSlugIds?(slug: string, limit: number): Promise<string[]>;
}
export interface IRouteRelation {
  source: string;
  sourceKey: string;
  target: string;
  targetKey: string;
}

export type RouteSourceProvider = () => IRouteSource[];

export const productSlugParam = "ecommerce.products.slug";
export const authorRouteParam = "social.profiles.id";

const guestRequestOptions = {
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

  /** A service detail placement accepts only the primary store's standalone
   * services. Resolve its scope once per Page, independent of URL and locale. */
  async serviceProductIds(pageId: string): Promise<Set<string> | undefined> {
    if (
      !this.sources.has("rbac.widgets") ||
      !this.sources.has("host.pages-to-widgets") ||
      !this.sources.has("host.widgets") ||
      !this.sources.has("host.widgets-to-external-widgets")
    )
      return;

    const pagesToWidgets = await this.all("host.pages-to-widgets", {
      filters: {
        and: [
          { column: "pageId", method: "eq", value: pageId },
          { column: "variant", method: "eq", value: "default" },
        ],
      },
    });
    const widgetIds = pagesToWidgets.flatMap(({ widgetId }) =>
      typeof widgetId === "string" ? [widgetId] : [],
    );
    if (!widgetIds.length) return;
    const widgets = await this.all("host.widgets", {
      filters: {
        and: [
          { column: "id", method: "inArray", value: widgetIds },
          { column: "variant", method: "eq", value: "default" },
        ],
      },
    });
    if (!widgets.length) return;
    const widgetsToExternalWidgets = await this.all(
      "host.widgets-to-external-widgets",
      {
        filters: {
          and: [
            {
              column: "widgetId",
              method: "inArray",
              value: widgets.map(({ id }) => id),
            },
            { column: "variant", method: "eq", value: "default" },
            { column: "externalModule", method: "eq", value: "rbac" },
          ],
        },
      },
    );
    const rbacModuleWidgetIds = widgetsToExternalWidgets.flatMap(
      ({ externalWidgetId }) =>
        typeof externalWidgetId === "string" ? [externalWidgetId] : [],
    );
    if (!rbacModuleWidgetIds.length) return;
    const details = await this.all("rbac.widgets", {
      filters: {
        and: [
          { column: "id", method: "inArray", value: rbacModuleWidgetIds },
          {
            column: "variant",
            method: "eq",
            value: "subject-ecommerce-module-service-detail-default",
          },
        ],
      },
    });
    if (!details.length) return;

    const stores = await this.find("ecommerce.stores", primaryStoreParams);
    const store = selectPrimaryStore(
      stores.flatMap(({ id, variant }) =>
        typeof variant === "string" ? [{ id, variant }] : [],
      ),
    );
    const ids = new Set<string>();
    if (!store) return ids;
    const storesToProducts = await this.all("ecommerce.stores-to-products", {
      filters: {
        and: [
          { column: "storeId", method: "eq", value: store.id },
          { column: "variant", method: "eq", value: "default" },
        ],
      },
    });
    for (const offer of storesToProducts) {
      if (
        typeof offer.productId === "string" &&
        isOpenStandaloneStoreOffer(offer.settings)
      ) {
        ids.add(offer.productId);
      }
    }
    return ids;
  }

  async publicAuthor(id: string) {
    if (!UUID_VALUE_REGEX.test(id) || !this.sources.has("social.profiles")) {
      return null;
    }
    return socialModuleProfileApi.authorFindById({
      id: id.toLowerCase(),
      options: guestRequestOptions,
    });
  }

  async publicAuthorIds(): Promise<string[]> {
    if (!this.sources.has("social.profiles")) return [];

    const ids: string[] = [];
    const limit = 100;
    for (let after: string | undefined; ;) {
      const authors = await socialModuleProfileApi.authorFind({
        params: { after, limit },
        options: guestRequestOptions,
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
    onCollectionRead?: (ids?: readonly string[]) => void,
  ): Promise<IRouteRecord[]> {
    const source = this.sources.get(name);
    if (!source) {
      throw new Error("Validation error. Unknown route source");
    }
    const records = await factory<IRouteRecord>({
      host: API_SERVICE_URL,
      route: source.route,
    }).find({
      params,
      onCollectionRead,
      options: { ...guestRequestOptions, signal },
    });
    if (!Array.isArray(records)) {
      throw new Error("Route source unavailable");
    }
    return records;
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
        options: { ...guestRequestOptions, signal },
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
      if (column === "slug" && this.sources.get(name)?.publicSlugIds) {
        const ids = await this.publicContentIds(name, value, 2);
        const records = await this.readableRecords(name, ids);
        return records.filter(
          (record) => ids.includes(record.id) && record.slug === value,
        );
      }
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
    const limit = Math.max(1, REACT_QUERY_MAX_CONCURRENT_QUERIES);
    for (let offset = 0; offset < ids.length; offset += limit) {
      const batch = await Promise.all(
        ids.slice(offset, offset + limit).map(async (id) => {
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
    return rbacModuleRoleApi.publicResourceIds({
      params: { resource: source.route },
      options: {
        headers: { "X-RBAC-SECRET-KEY": RBAC_SECRET_KEY },
        redirect: "error",
        signal,
      },
    });
  }

  async publicContentIds(
    name: string,
    slug: string,
    limit: number,
  ): Promise<string[]> {
    const source = this.sources.get(name);
    if (!source?.publicSlugIds) {
      throw new Error("Configuration error. Public slug route is unavailable");
    }
    const ids = await source.publicSlugIds(slug, limit);
    if (ids.length > limit) {
      throw new Error("Public page content exceeds the route candidate limit");
    }
    return ids;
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
      let ids: readonly string[] | undefined;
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
            (positions) => {
              ids = positions;
            },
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

      // Advance the cursor even when the last record in the batch was denied.
      const byId = new Map(records.map((record) => [record.id, record]));
      const positions = ids ?? records.map(({ id }) => id);
      for (const id of positions) {
        signal.throwIfAborted();
        if (after && id <= after) {
          throw new Error("Page search route records are out of ID order");
        }
        after = id;
        yield { id, record: byId.get(id) };
      }
      if (positions.length < batchSize) {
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
    try {
      return await this.all(name, {}, column === "id");
    } catch (error) {
      if (
        !error ||
        typeof error !== "object" ||
        !("status" in error) ||
        ![401, 403].includes(Number(error.status))
      ) {
        throw error;
      }
      return this.exactPublicRecords(name);
    }
  }

  async all(
    name: string,
    params: FindServiceProps["params"] = {},
    checkDetail = false,
  ): Promise<IRouteRecord[]> {
    const source = this.sources.get(name);
    if (!source) {
      throw new Error("Validation error. Unknown route source");
    }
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
    let offset = 0;
    const limit = 100;
    while (true) {
      let ids: readonly string[] | undefined;
      const batch = await this.find(
        name,
        { ...params, orderBy, offset, limit },
        undefined,
        (positions) => {
          ids = positions;
        },
      );
      const size = ids?.length ?? batch.length;
      offset += size;
      if (offset > SEO_SITEMAP_MAX_CANDIDATES) {
        throw new Error(
          "Validation error. Route enumeration exceeds the URL limit",
        );
      }
      // The SDK already checked each detail on metadata-only collections.
      if (checkDetail && !ids) {
        const records = await this.readableRecords(
          name,
          batch.map(({ id }) => id),
        );
        result.push(...records);
      } else {
        result.push(...batch);
      }
      if (size < limit) {
        return result;
      }
    }
  }
}
