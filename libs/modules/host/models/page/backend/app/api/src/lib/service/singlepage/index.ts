import { createModule } from "../module";
import { createModules } from "@sps/host/backend/app/api/src/lib/modules";
import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import {
  CRUDService,
  type FindByIdServiceProps,
} from "@sps/shared-backend-api";
import { internationalization } from "@sps/shared-configuration";
import { Table } from "@sps/host/models/page/backend/repository/database";
import {
  buildTreePaths,
  extractRouteParams,
  isSeoIndexablePage,
  pageRedirectError,
  pageRedirectSourcePath,
  resolvePageRedirect,
  SEO_SITEMAP_MAX_CANDIDATES,
  type IRouteParams,
} from "@sps/shared-utils";
import { Service as RoutingService } from "../startup/routing";
import {
  authorRouteParam,
  productSlugParam,
  isIndexableRouteRecord,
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
import { Service as SeoService } from "../startup/seo";
import { Service as ContentService } from "../startup/content";
import { getPageContentModules } from "./content/configuration";
import { Service as IndexingCheck } from "../startup/indexing/check";
import { Service as IndexingScan } from "../startup/indexing/scan";
import { Service as IndexingPages } from "../startup/indexing/pages";
import { Service as IndexingSubmit } from "../startup/indexing/submit";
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

  get indexingCheck() {
    return new IndexingCheck(this.indexing);
  }
  get indexingScan() {
    return new IndexingScan(this.indexing);
  }
  get indexingPages() {
    return new IndexingPages(this.indexing);
  }
  get indexingSubmit() {
    return new IndexingSubmit(this.indexing);
  }
  get indexing() {
    return new IndexingService({
      urls: () => this.urls({ indexableOnly: true }),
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

  private redirectPages() {
    return this.find({
      params: {
        filters: {
          and: [{ column: "variant", method: "eq", value: "redirect" }],
        },
      },
    });
  }

  async redirectByUrl(url: string) {
    const path = pageRedirectSourcePath(url);
    if (!path) return;
    // Use the unique URL index for the common miss. Read the graph only
    // when an active redirect needs a runtime cycle check.
    const [match] = await this.find({
      params: {
        filters: {
          and: [
            { column: "url", method: "eq", value: path },
            { column: "variant", method: "eq", value: "redirect" },
          ],
        },
        limit: 1,
      },
    });
    if (!match) return;
    const languages = internationalization.languages.map(({ code }) => code);
    return resolvePageRedirect(path, await this.redirectPages(), languages);
  }

  private async validateRedirect(
    page: { url: unknown; variant?: string; metadata?: unknown },
    id?: string,
  ) {
    if (page.variant !== "redirect") {
      return;
    }
    if (typeof page.url !== "string") {
      throw new Error("Validation error. Redirect Page URL must be a string");
    }

    const languages = internationalization.languages.map(({ code }) => code);
    const pages = await this.redirectPages();
    const others = pages.filter((candidate) => candidate.id !== id);
    const error = pageRedirectError(
      { ...page, url: page.url },
      languages,
      others,
    );
    if (error) {
      throw new Error(`Validation error. ${error}`);
    }
  }

  protected override async insert(data: Record<string, unknown>) {
    if (data.variant !== "redirect") {
      return super.insert(data);
    }

    const url = data.url === undefined ? "/" : data.url;
    return (this.repository as Repository).withRedirectWrite(async () => {
      await this.validateRedirect({
        url,
        variant: "redirect",
        metadata: data.metadata,
      });
      return super.insert(data);
    });
  }

  override async update(props: {
    id: string;
    data: Partial<typeof Table.$inferSelect>;
  }) {
    const { id, data } = props;
    if (
      data.variant !== "redirect" &&
      data.url === undefined &&
      data.metadata === undefined
    ) {
      return super.update(props);
    }

    // A concurrent activation can reuse either saved field.
    return (this.repository as Repository).withRedirectWrite(async () => {
      if (data.variant !== undefined && data.variant !== "redirect") {
        return super.update(props);
      }

      const saved = await this.findById({ id });
      if (saved) {
        const effective = {
          url: data.url === undefined ? saved.url : data.url,
          variant: data.variant === undefined ? saved.variant : data.variant,
          metadata:
            data.metadata === undefined ? saved.metadata : data.metadata,
        };
        await this.validateRedirect(effective, id);
      }
      return super.update(props);
    });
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
      if (["hidden", "draft", "redirect"].includes(page.variant)) {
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

  async withUrls(props: { id: string; maxUrls?: number }) {
    const page = await this.findById({ id: props.id });
    if (!page || ["hidden", "draft", "redirect"].includes(page.variant)) {
      throw new Error("Not Found error. Page not found");
    }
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
      const serviceIds =
        token === productSlugParam && isSeoIndexablePage(page)
          ? await this.routing.serviceProductIds(page.id)
          : undefined;
      // A concrete route must resolve to one guest-readable record.
      const values = new Map<string, string | undefined>();
      for (const record of records) {
        const value = record[match[3]];
        if (typeof value !== "string" && typeof value !== "number") continue;
        const segmentValue = encodeURIComponent(String(value));
        if (
          !isIndexableRouteRecord(record, serviceIds) ||
          (values.has(segmentValue) && values.get(segmentValue) !== record.id)
        ) {
          values.set(segmentValue, undefined);
        } else {
          values.set(segmentValue, record.id);
        }
      }
      segments.push(
        [...values.keys()].filter((value) => values.get(value) !== undefined),
      );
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

  async urls(props: { indexableOnly?: boolean } = {}): Promise<IPageUrl[]> {
    const urls = new Map<string, IPageUrl>();
    const pages = await this.routePages();
    const exclusions: (typeof pages)[number][] = [];
    for (const page of pages) {
      if (
        ["hidden", "draft", "redirect"].includes(page.variant) ||
        (props.indexableOnly && !isSeoIndexablePage(page))
      ) {
        // A more specific non-indexable route still owns matching URLs.
        exclusions.push(page);
        continue;
      }
      const { urls: expandedUrls, ...expandedPage } = await this.withUrls({
        id: page.id,
        maxUrls: SEO_SITEMAP_MAX_CANDIDATES,
      });
      if (props.indexableOnly && !isSeoIndexablePage(expandedPage)) {
        exclusions.push(expandedPage);
        continue;
      }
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
        ) {
          continue;
        }
        if (!urls.has(entry.url)) {
          urls.set(entry.url, {
            ...entry,
            pageId: page.id,
            variant: expandedPage.variant,
          });
          if (urls.size > SEO_SITEMAP_MAX_CANDIDATES) {
            throw new Error(
              "Validation error. Page enumeration exceeds the URL limit",
            );
          }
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
