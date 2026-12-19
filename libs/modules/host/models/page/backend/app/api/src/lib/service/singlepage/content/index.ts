import {
  ContentDocument,
  createContentPolicy,
  defaultContentLimits,
  type IContentPolicy,
} from "@sps/shared-frontend-api/markdown";
import type {
  IContentModel,
  IContentModule,
  IPageContentResult,
} from "@sps/shared-frontend-api";
import { internationalization } from "@sps/shared-configuration";
import { consistencyContext } from "@sps/shared-backend-api";
import { contentModules } from "@sps/host/backend/app/api/src/lib/content-modules";
import {
  CONSISTENCY_LEASE_MS,
  CONSISTENCY_MAX_DEPENDENCIES,
  createMemoryCache,
  HTTP_CACHE_MAX_ENTRY_BYTES,
  MIDDLEWARE_HTTP_CACHE,
  PUBLIC_READ_CACHE_MAX_SIZE,
  PUBLIC_READ_CACHE_TTL_MS,
  resolveSeoRoute,
  type IRouteParams,
} from "@sps/shared-utils";
import type { IResolvedPage } from "@sps/host/models/page/sdk/model";

const pageSource = "host/models/page";

interface IPageReader {
  findByUrl(props: {
    url: string;
    maxPages: number;
    resolveParams: (params: IRouteParams) => Promise<boolean>;
  }): Promise<IResolvedPage | undefined>;
  publicRouteIds?(name: string, slug: string, limit: number): Promise<string[]>;
}

export class Service {
  protected registries: Readonly<Record<string, IContentModule>> =
    contentModules;
  private policy?: IContentPolicy;
  private mountedModules?: ReadonlySet<string>;
  private moduleOverrides?: Readonly<Record<string, IContentModule>>;
  private readonly readerIds = new WeakMap<object, number>();
  private nextReader = 0;
  private readonly pending = new Map<string, Promise<void>>();
  private readonly cacheOptions = this.createReadCacheOptions();
  private readonly reads = createMemoryCache(this.cacheOptions);

  // Keep the publication checks warm even when rendering a large catalog
  // has already evicted the underlying SDK batches from the read cache.
  private readonly publications = createMemoryCache(this.cacheOptions);

  constructor(private readonly pages: IPageReader) {}

  configureModules(
    modules: ReadonlySet<string>,
    registries?: Readonly<Record<string, IContentModule>>,
  ) {
    if (
      modules !== this.mountedModules ||
      registries !== this.moduleOverrides
    ) {
      this.policy = createContentPolicy(
        { ...this.registries, ...registries },
        modules,
      );
      this.reads.clear();
      this.publications.clear();
      this.mountedModules = modules;
      this.moduleOverrides = registries;
    }
  }

  get effectivePolicy() {
    return (this.policy ??= createContentPolicy(this.registries));
  }

  searchSource(name: string): IContentModel | undefined {
    const policy = this.effectivePolicy;
    const entity = policy.routeSources.get(name);
    return entity ? policy.sources.get(entity) : undefined;
  }

  protected createLimits() {
    return { pages: 1024, ...defaultContentLimits };
  }

  protected createReadCacheOptions() {
    return {
      enabled: MIDDLEWARE_HTTP_CACHE === "true" && PUBLIC_READ_CACHE_TTL_MS > 0,
      ttlMs: CONSISTENCY_LEASE_MS,
      maxSize: Math.min(PUBLIC_READ_CACHE_MAX_SIZE, 512),
      maxBytes: Math.min(HTTP_CACHE_MAX_ENTRY_BYTES, 64 * 1024),
    };
  }

  // A document can exceed the Consistency dependency budget even though
  // every SDK page has a complete, independently verifiable snapshot.
  private readonly guestRead = async <T>(
    reader: object,
    params: unknown,
    load: () => Promise<T>,
    complete: (result: T) => boolean,
    cache = this.reads,
  ): Promise<T> => {
    const parent = consistencyContext.getStore();
    if (
      !this.cacheOptions.enabled ||
      !parent ||
      parent.database ||
      !parent.isCurrent?.()
    ) {
      return load();
    }
    let id = this.readerIds.get(reader);
    if (id === undefined) {
      id = this.nextReader++;
      this.readerIds.set(reader, id);
    }
    const key = JSON.stringify([id, params]);
    const saved = await cache.getAsync<T>(key);
    if (saved !== undefined) {
      return structuredClone(saved);
    }
    const pending = this.pending.get(key);
    if (pending) {
      // Share the wait only. Each caller validates and records its own read.
      await pending;
      const shared = await cache.getAsync<T>(key);
      if (shared !== undefined) return structuredClone(shared);
      parent.complete = false;
      return load();
    }
    const scope = {
      isCovered: parent.isCovered,
      isCurrent: parent.isCurrent,
      dependencies: new Map<string, string>(),
      resources: new Set<string>(),
      complete: true,
    };
    const request = consistencyContext.run(scope, async () => {
      const value = await load();
      if (
        scope.complete &&
        scope.dependencies.size &&
        scope.dependencies.size <= CONSISTENCY_MAX_DEPENDENCIES &&
        scope.isCurrent?.() &&
        complete(value) &&
        Buffer.byteLength(JSON.stringify(value)) <= this.cacheOptions.maxBytes
      ) {
        cache.set(key, value);
      }
      return value;
    });
    this.pending.set(
      key,
      request.then(
        () => undefined,
        () => undefined,
      ),
    );
    try {
      const result = await request;
      // Replay the captured dependencies into the caller, including on a miss.
      if (result === undefined || cache.get(key) !== result) {
        parent.complete = false;
        return result;
      }
      return structuredClone(result);
    } catch (error) {
      parent.complete = false;
      throw error;
    } finally {
      this.pending.delete(key);
    }
  };

  private document(
    pathname: string,
    language: string,
    limits = this.createLimits(),
  ) {
    return new ContentDocument(
      this.effectivePolicy,
      limits,
      pathname,
      language,
      this.guestRead,
      this.pages.publicRouteIds?.bind(this.pages),
    );
  }

  /** Applies the same guest rendering policy to an already selected Page. */
  async isPublished(props: {
    page: IResolvedPage;
    pathname: string;
    language: string;
    resolvedIds?: ReadonlyMap<string, string | undefined>;
  }): Promise<boolean> {
    const limits = this.createLimits();
    const context = this.document(props.pathname, props.language, limits);
    const check = async () => {
      if (
        await context.resolveParams(props.page.routeParams, props.resolvedIds)
      ) {
        const result = await context.blocks(pageSource, props.page);
        if (result?.blocks.length) return true;
      }
      if (context.partial) {
        throw new Error("Public page content is incomplete");
      }
      return false;
    };

    // Page fields and route IDs are supplied by the caller, outside the
    // dependency collector. Include them alongside the locale and read limits.
    const params = {
      ...props,
      resolvedIds: props.resolvedIds && [...props.resolvedIds],
      limits,
    };
    if (
      Buffer.byteLength(JSON.stringify(params)) > this.cacheOptions.maxBytes
    ) {
      return check();
    }
    return this.guestRead(
      this.effectivePolicy,
      params,
      check,
      (published) => published && !context.partial,
      this.publications,
    );
  }

  async resolve(url: string): Promise<IPageContentResult> {
    const route = resolveSeoRoute(
      url,
      internationalization.languages.map(({ code }) => code),
      internationalization.defaultLanguage.code,
    );
    const limits = this.createLimits();
    const context = this.document(route.pathname, route.language, limits);
    const resolved = await this.pages.findByUrl({
      url: route.pathname,
      maxPages: limits.pages,
      resolveParams: (params) => context.resolveParams(params),
    });
    const result = await context.blocks(pageSource, resolved);
    if (!result?.blocks.length) {
      throw new Error("Not Found error. Public page content not found");
    }
    return { language: route.language, ...result };
  }
}
