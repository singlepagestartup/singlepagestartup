import { createModule } from "../module";
import { createModules } from "@sps/host/backend/app/api/src/lib/modules";
import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import {
  CRUDService,
  type FindByIdServiceProps,
} from "@sps/shared-backend-api";
import { Table } from "@sps/host/models/page/backend/repository/database";
import {
  buildTreePaths,
  extractRouteParams,
  isSeoIndexablePage,
  SEO_SITEMAP_MAX_CANDIDATES,
  type IRouteParams,
} from "@sps/shared-utils";
import { Service as RoutingService } from "../startup/routing";
import {
  authorRouteParam,
  getPageRouteSourceProvider,
  type IRouteSource,
  type IRouteRecord,
  type RouteSourceProvider,
} from "./routing";
import type {
  IPageSeoDraft,
  IPageUrl,
  IResolvedPage,
} from "@sps/host/models/page/sdk/model";
import { internationalization } from "@sps/shared-configuration";
import { Service as SeoService } from "../startup/seo";
import { requiresPublicContent } from "./seo/utils";
import { Service as ContentService } from "../startup/content";
import { getPageContentModules } from "./content/configuration";
import { Service as IndexingService } from "../startup/indexing";
import { Service as SearchService } from "../startup/search";
import type { Repository } from "../../repository";

export interface EntityWithUrls extends Record<string, unknown> {
  urls: { url: string }[];
}
export interface FindByUrlServiceProps extends Partial<FindByIdServiceProps> {
  url: string;
}

interface IFindContentPage {
  maxPages: number;
  resolveParams: (params: IRouteParams) => Promise<boolean>;
}

@injectable()
@injectFromBase()
export class Service extends CRUDService<(typeof Table)["$inferSelect"]> {
  get modules() {
    return this.appAssembly.getOrCreate(createModules);
  }

  get module() {
    return this.appAssembly.getOrCreate(createModule);
  }

  private routeSourceProvider?: RouteSourceProvider;
  private scopedRouting = new RoutingService();
  private explicitRouting?: RoutingService;
  private readonly seoService = new SeoService({
    findByUrl: (props, records) => this.findByUrl(props, records),
    previewByUrl: (props, records) => this.previewByUrl(props, records),
    indexableLanguages: (props) => this.indexableLanguages(props),
  });
  private readonly contentService = new ContentService({
    findByUrl: ({ url, ...options }) => this.resolvePage(url, options),
    publicRouteIds: (name, slug, limit) =>
      this.routing.publicContentIds(name, slug, limit),
  });

  get content() {
    const config = getPageContentModules(this.appAssembly);
    if (config.mounted) {
      this.contentService.configureModules(config.mounted, config.registries);
    }
    return this.contentService;
  }

  get indexing() {
    return new IndexingService({
      urls: () => this.urls(),
      repository: (origin) => (this.repository as Repository).indexing(origin),
    });
  }

  get search() {
    const routing = this.routing;
    return new SearchService({
      repository: (this.repository as Repository).search,
      routing: {
        searchRecords: (props) =>
          routing.searchRecords({
            ...props,
            read: this.content.searchSource(props.name)?.search,
          }),
        searchRecord: (name, id, signal) =>
          routing.searchRecord(name, id, signal, {
            read: this.content.searchSource(name)?.api?.findById,
          }),
      },
      page: async (cursor) => {
        if (cursor?.bindings?.length) {
          const current = await this.findById({ id: cursor.pageId });
          if (current) {
            return current;
          }
        }
        const [page] = await this.find({
          params: {
            ...(cursor && {
              filters: {
                and: [{ column: "id", method: "gt", value: cursor.pageId }],
              },
            }),
            orderBy: { and: [{ column: "id", method: "asc" }] },
            limit: 1,
          },
        });
        return page;
      },
    });
  }

  get routing() {
    if (this.explicitRouting) {
      return this.explicitRouting;
    }
    const provider = getPageRouteSourceProvider(this.appAssembly);
    if (provider !== this.routeSourceProvider) {
      this.routeSourceProvider = provider;
      this.scopedRouting = new RoutingService(provider);
    }
    return this.scopedRouting;
  }

  set routing(routing: RoutingService) {
    this.explicitRouting = routing;
  }

  get seo() {
    this.seoService.routing = this.routing;
    return this.seoService;
  }

  configureRouting(sources: IRouteSource[]) {
    this.routing = new RoutingService(sources);
  }

  protected async routePages(maxPages?: number) {
    const records = maxPages
      ? await this.find({ params: { limit: maxPages + 1 } })
      : await this.find();
    if (maxPages && records.length > maxPages) {
      throw new Error("Public page content exceeds the Page lookup limit");
    }

    return records.sort(
      (a, b) =>
        (a.url.match(/\[/g)?.length || 0) - (b.url.match(/\[/g)?.length || 0) ||
        a.id.localeCompare(b.id),
    );
  }

  async findByUrl(
    props: FindByUrlServiceProps,
    routeRecords?: Map<string, IRouteRecord>,
  ) {
    return this.resolvePage(props.url, undefined, routeRecords);
  }

  /** Resolve the concrete URL for the authenticated SEO editor's Page draft. */
  async previewByUrl(
    props: { url: string; page: IPageSeoDraft },
    routeRecords?: Map<string, IRouteRecord>,
  ) {
    if (/\[|\]/.test(props.url)) {
      throw new Error("Validation error. Enter a concrete Page URL");
    }
    const page = await this.resolvePage(
      props.url,
      undefined,
      routeRecords,
      props.page,
    );
    if (page.id !== props.page.id) {
      throw new Error("Not Found error. Page not found");
    }
    return page;
  }

  private async resolvePage(
    url: string,
    content?: IFindContentPage,
    routeRecords?: Map<string, IRouteRecord>,
    draft?: IPageSeoDraft,
  ) {
    if (url.includes("?")) {
      throw new Error("Validation error. Query parameters are not allowed");
    }
    const pages = await this.routePages(content?.maxPages);
    if (draft) {
      const target = pages.find((page) => page.id === draft.id);
      if (!target) {
        throw new Error("Not Found error. Page not found");
      }
      try {
        extractRouteParams({ url, mask: target.url });
      } catch {
        throw new Error("Not Found error. Page not found");
      }
    }
    for (const savedPage of pages) {
      const previewingPage = draft?.id === savedPage.id;
      const page = previewingPage ? { ...savedPage, ...draft } : savedPage;
      let routeParams: Record<string, string>;
      try {
        routeParams = extractRouteParams({ url, mask: page.url });
      } catch {
        continue;
      }
      if (content) {
        if (
          isSeoIndexablePage(page) &&
          (await content.resolveParams(routeParams))
        ) {
          return { ...page, routeParams };
        }
        break;
      }
      if (["hidden", "draft"].includes(page.variant)) {
        if (previewingPage) {
          routeRecords?.clear();
          return { ...page, routeParams };
        }
        throw new Error("Not Found error. Page not found");
      }
      routeRecords?.clear();
      // Application pages resolve their route shell here; authenticated data
      // remains in the client-side domain readers.
      if (page.variant === "noindex") {
        return { ...page, routeParams };
      }
      let exists = true;
      for (const [key, value] of Object.entries(routeParams)) {
        if (key.includes(":pagination:")) {
          const numbers = await this.processPaginationSegment(key);
          if (value !== "1" && !numbers.includes(value)) exists = false;
          continue;
        }
        const match =
          /^([a-z][a-z0-9-]*)\.([a-z][a-z0-9-]*)\.([a-zA-Z][a-zA-Z0-9_]*)$/.exec(
            key,
          );
        if (!match)
          throw new Error("Validation error. Unsupported Page URL mask");
        let decoded: string;
        try {
          decoded = decodeURIComponent(value);
        } catch {
          exists = false;
          break;
        }
        if (
          key === authorRouteParam &&
          this.routing.usesPublicAuthorRoute(page)
        ) {
          exists = Boolean(await this.routing.publicAuthor(decoded));
          if (!exists) break;
          continue;
        }
        const records = await this.routing.resolve(
          match[1] + "." + match[2],
          match[3],
          decoded,
        );
        if (records.length !== 1) {
          exists = false;
          break;
        }
        const { variant } = records[0];
        if (variant === "hidden" || variant === "draft") {
          throw new Error("Not Found error. Page not found");
        }
        routeRecords?.set(key, records[0]);
      }
      if (exists) {
        return { ...page, routeParams };
      }
    }
    throw new Error("Not Found error. Page not found");
  }

  protected async processPaginationSegment(
    segment: string,
    options: { maxUrls?: number } = {},
  ) {
    const [name, pagination, size] = segment.split(":");
    const pageSize = Number(size);
    if (
      pagination !== "pagination" ||
      !/^[1-9]\d*$/.test(size) ||
      !Number.isSafeInteger(pageSize)
    )
      throw new Error("Validation error. Invalid pagination format");
    const records = await this.routing.enumerate(name.replace(/\.$/, ""));
    const pages = Math.ceil(records.length / pageSize);
    if (options.maxUrls && pages > options.maxUrls)
      throw new Error("Validation error. Pagination exceeds the URL limit");
    return [
      "",
      ...Array.from({ length: Math.max(0, pages - 1) }, (_, i) =>
        String(i + 2),
      ),
    ];
  }

  async withUrls(props: {
    id: string;
    maxUrls?: number;
    routeSlugIds?: Map<string, Map<string, string | undefined>>;
  }) {
    const page = await this.findById({ id: props.id });
    if (!page || ["hidden", "draft"].includes(page.variant))
      throw new Error("Not Found error. Page not found");
    const segments: (string | string[])[] = [];
    for (const segment of page.url.split("/").filter(Boolean)) {
      if (!segment.includes("[")) {
        segments.push(segment);
        continue;
      }
      const token = /^\[([^\[\]]+)\]$/.exec(segment)?.[1];
      if (!token)
        throw new Error("Validation error. Unsupported Page URL mask");
      if (token.includes(":pagination:")) {
        segments.push(await this.processPaginationSegment(token, props));
        continue;
      }
      if (
        token === authorRouteParam &&
        this.routing.usesPublicAuthorRoute(page)
      ) {
        segments.push(await this.routing.publicAuthorIds());
        continue;
      }
      const match =
        /^([a-z][a-z0-9-]*)\.([a-z][a-z0-9-]*)\.([a-zA-Z][a-zA-Z0-9_]*)$/.exec(
          token,
        );
      if (!match)
        throw new Error("Validation error. Unsupported Page URL mask");
      const records = await this.routing.enumerate(
        match[1] + "." + match[2],
        match[3],
      );
      if (match[3] === "slug" && props.routeSlugIds) {
        const ids = new Map<string, string | undefined>();
        for (const record of records) {
          if (typeof record.slug !== "string") {
            continue;
          }
          const value = encodeURIComponent(record.slug);
          if (!ids.has(value)) {
            ids.set(value, record.id);
          } else if (ids.get(value) !== record.id) {
            ids.set(value, undefined);
          }
        }
        props.routeSlugIds.set(token, ids);
      }
      segments.push([
        ...new Set(
          records
            .filter(({ variant }) =>
              isSeoIndexablePage({
                variant: typeof variant === "string" ? variant : undefined,
              }),
            )
            .map((record) => record[match[3]])
            .filter(
              (value) => typeof value === "string" || typeof value === "number",
            )
            .map((value) => encodeURIComponent(String(value))),
        ),
      ]);
    }
    const count = segments.reduce(
      (count, segment) => count * (Array.isArray(segment) ? segment.length : 1),
      1,
    );
    if (props.maxUrls && count > props.maxUrls)
      throw new Error(
        "Validation error. Page mask exceeds the URL enumeration limit",
      );
    const paths = segments.length ? buildTreePaths({ segments }) : [[]];
    return {
      ...page,
      urls: paths.map((path) => ({
        url: "/" + path.join("/").replace(/\/$/, ""),
      })),
    };
  }

  async indexableLanguages(props: {
    page: IResolvedPage;
    pathname: string;
    resolvedIds?: ReadonlyMap<string, string | undefined>;
  }): Promise<string[]> {
    const languages = internationalization.languages.map(({ code }) => code);
    if (!isSeoIndexablePage(props.page)) {
      return [];
    }
    if (!requiresPublicContent(props.page)) {
      return languages;
    }
    const published: string[] = [];
    for (const language of languages) {
      if (await this.content.isPublished({ ...props, language })) {
        published.push(language);
      }
    }
    return published;
  }

  async urls() {
    const urls = new Map<string, IPageUrl>();
    const pages = await this.routePages();
    for (const [index, page] of pages.entries()) {
      if (["hidden", "draft"].includes(page.variant)) continue;
      const exclusions = pages
        .slice(0, index)
        .filter((candidate) => ["hidden", "draft"].includes(candidate.variant));
      const routeSlugIds = new Map<string, Map<string, string | undefined>>();
      const { urls: expandedUrls, ...expandedPage } = await this.withUrls({
        id: page.id,
        maxUrls: SEO_SITEMAP_MAX_CANDIDATES,
        ...(requiresPublicContent(page) && { routeSlugIds }),
      });
      const candidates: IPageUrl[] = [];
      for (const entry of expandedUrls) {
        if (
          exclusions.some((candidate) => {
            try {
              extractRouteParams({ url: entry.url, mask: candidate.url });
              return true;
            } catch {
              return false;
            }
          })
        )
          continue;
        if (!urls.has(entry.url)) {
          candidates.push({
            ...entry,
            pageId: page.id,
            variant: page.variant,
          });
        }
      }
      if (urls.size + candidates.length > SEO_SITEMAP_MAX_CANDIDATES) {
        throw new Error(
          "Validation error. Page enumeration exceeds the URL limit",
        );
      }
      if (isSeoIndexablePage(page) && requiresPublicContent(page)) {
        // Check a few concrete candidates at a time; each document has
        // its own bounded guest reads and shares the Page read cache.
        const batchSize = 4;
        for (let offset = 0; offset < candidates.length; offset += batchSize) {
          const batch = await Promise.all(
            candidates.slice(offset, offset + batchSize).map(async (entry) => {
              const routeParams = extractRouteParams({
                url: entry.url,
                mask: expandedPage.url,
              });
              const resolvedIds = new Map<string, string | undefined>();
              for (const [key, value] of Object.entries(routeParams)) {
                const ids = routeSlugIds.get(key);
                if (ids) {
                  resolvedIds.set(key, ids.get(value));
                }
              }
              const languages = await this.indexableLanguages({
                page: { ...expandedPage, routeParams },
                pathname: entry.url,
                ...(resolvedIds.size > 0 && { resolvedIds }),
              });
              return { ...entry, languages };
            }),
          );
          for (const entry of batch) {
            urls.set(entry.url, entry);
          }
        }
      } else {
        for (const entry of candidates) {
          urls.set(entry.url, entry);
        }
      }
    }
    return [...urls.values()];
  }

  async urlSegmentValue(props: { url: string; segment: string }) {
    const page = await this.findByUrl(props);
    const params =
      page.routeParams ??
      extractRouteParams({ url: props.url, mask: page.url });
    const key = Object.keys(params).find((key) => key.includes(props.segment));
    return key ? params[key] : null;
  }
}
