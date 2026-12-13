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
import { contentModules } from "@sps/host/backend/app/api/src/lib/content-modules";
import { resolveSeoRoute, type IRouteParams } from "@sps/shared-utils";
import type { IResolvedPage } from "@sps/host/models/page/sdk/model";

const pageSource = "host/models/page";

interface IPageReader {
  findByUrl(props: {
    url: string;
    maxPages: number;
    resolveParams: (params: IRouteParams) => Promise<boolean>;
  }): Promise<IResolvedPage | undefined>;
}

export class Service {
  protected registries: Readonly<Record<string, IContentModule>> =
    contentModules;
  private policy?: IContentPolicy;
  private mountedModules?: ReadonlySet<string>;
  private moduleOverrides?: Readonly<Record<string, IContentModule>>;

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
      this.mountedModules = modules;
      this.moduleOverrides = registries;
    }
  }

  private get effectivePolicy() {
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

  async resolve(url: string): Promise<IPageContentResult> {
    const policy = this.effectivePolicy;
    const route = resolveSeoRoute(
      url,
      internationalization.languages.map(({ code }) => code),
      internationalization.defaultLanguage.code,
    );
    const limits = this.createLimits();
    const context = new ContentDocument(
      policy,
      limits,
      route.pathname,
      route.language,
    );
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
