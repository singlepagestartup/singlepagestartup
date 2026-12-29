import { Service as RoutingService } from "@sps/host/models/page/backend/app/api/src/lib/service/startup/routing";
import {
  isIndexableRouteRecord,
  productSlugParam,
  type IRouteRecord,
} from "../routing";
import type { IModel as IMetadata } from "@sps/host/models/metadata/sdk/model";
import { api as metadataApi } from "@sps/host/models/metadata/sdk/server";
import { api as pagesToMetadataApi } from "@sps/host/relations/pages-to-metadata/sdk/server";
import { internationalization } from "@sps/shared-configuration";
import {
  NEXT_PUBLIC_HOST_METADATA_TITLE,
  NEXT_PUBLIC_HOST_METADATA_DESCRIPTION,
  NEXT_PUBLIC_HOST_METADATA_ICON,
  NEXT_PUBLIC_HOST_SERVICE_URL,
  resolveSeoRoute,
  getSeoCanonicalUrl,
  isSeoIndexablePage,
  renderMetadataTemplate,
  MetadataMaskError,
} from "@sps/shared-utils";
import type { IGeneratePageSeoProps } from "./interface";
import type {
  IResolvedPage,
  IPageSeoResult,
  IResolvedPageSeo,
  ISeoMetadata,
  ISeoPreviewProps,
  IPageSeoDraft,
  IPageSeoSources,
  ISeoCoverSource,
  SeoTextSource,
} from "@sps/host/models/page/sdk/model";
import { createMetadataContext, pageCover } from "./content";
import {
  absoluteHttpUrl,
  meaningfulPageText,
  plainText,
  notFound,
} from "./utils";

interface IPageReader {
  findByUrl: (
    props: { url: string },
    records?: Map<string, IRouteRecord>,
  ) => Promise<IResolvedPage | undefined>;
  previewByUrl: (
    props: { url: string; page: IPageSeoDraft },
    records?: Map<string, IRouteRecord>,
  ) => Promise<IResolvedPage | undefined>;
}

export class Service {
  routing = new RoutingService();
  constructor(private readonly pages: IPageReader) {}
  private async assemble(
    props: IGeneratePageSeoProps,
    records = new Map<string, IRouteRecord>(),
  ): Promise<IPageSeoResult> {
    const language =
      props.language || internationalization.defaultLanguage.code;
    const route = { pathname: props.url };
    const resolvedPage =
      props.page ||
      (await this.pages.findByUrl({ url: route.pathname }, records));
    if (
      !resolvedPage ||
      (!props.pagePreview &&
        ["hidden", "draft", "redirect"].includes(resolvedPage.variant))
    ) {
      notFound();
    }
    const page = resolvedPage;
    const pageId = page.id;
    const canonicalPath = {
      origin: NEXT_PUBLIC_HOST_SERVICE_URL,
      pathname: route.pathname,
    };
    const canonical = getSeoCanonicalUrl({ ...canonicalPath, language });
    const serviceIds =
      records.has(productSlugParam) && isSeoIndexablePage(page)
        ? await this.routing.serviceProductIds(page.id)
        : undefined;
    const indexable =
      isSeoIndexablePage(page) &&
      [...records].every(([key, record]) =>
        isIndexableRouteRecord(
          record,
          key === productSlugParam ? serviceIds : undefined,
        ),
      );
    const languages =
      indexable && !props.metadataDraft && !props.pagePreview
        ? Object.fromEntries(
            internationalization.languages.map(({ code }) => [
              code,
              getSeoCanonicalUrl({ ...canonicalPath, language: code }),
            ]),
          )
        : undefined;
    const base: ISeoMetadata = {
      metadataBase: new URL(NEXT_PUBLIC_HOST_SERVICE_URL).href,
      alternates: { canonical, ...(languages && { languages }) },
      robots: { index: indexable, follow: true },
    };
    const options = props.metadataDraft
      ? { ...props.options, cache: "no-store" as const }
      : props.options;
    const context = createMetadataContext(
      page,
      language,
      this.routing,
      records,
    );
    const [primaries, links, directCover] = await Promise.all([
      metadataApi.find({
        options,
        params: {
          filters: {
            and: [{ column: "variant", method: "eq", value: "primary" }],
          },
          orderBy: { and: [{ column: "id", method: "asc" }] },
        },
      }),
      pagesToMetadataApi.find({
        options,
        params: {
          filters: {
            and: [{ column: "pageId", method: "eq", value: page.id }],
          },
          orderBy: {
            and: [
              { column: "orderIndex", method: "asc" },
              { column: "id", method: "asc" },
            ],
          },
        },
      }),
      pageCover(page.id, language),
    ]);
    if (!primaries || !links)
      throw new Error("SEO metadata response is unavailable");
    const primary = primaries.find((entry) => entry.variant === "primary");
    let selected: IMetadata | undefined;
    for (const link of links) {
      // Guest collection hydration skips denied details and tracks the ID
      // for revalidation, so a hidden link can fall through to the next one.
      const records = await metadataApi.find({
        options,
        params: {
          filters: {
            and: [{ column: "id", method: "eq", value: link.metadataId }],
          },
        },
      });
      if (!records) throw new Error("Linked SEO metadata is unavailable");
      selected = records.find((entry) => entry.id === link.metadataId);
      if (selected) break;
    }
    if (props.metadataDraft)
      selected = { id: "preview", ...props.metadataDraft } as IMetadata;
    const diagnostics: string[] = [];
    if (selected || primary) context.setMetadata((selected || primary)!);
    async function text(
      value: string | null | undefined,
      fallback?: string,
      list = false,
    ): Promise<string | undefined> {
      if (!value?.trim()) return fallback;
      try {
        const renderedText = await renderMetadataTemplate(value, {
          language,
          list,
          resolve: (reference) => context.resolve(reference),
        });

        // A selected template can deliberately resolve to empty text.
        return plainText(renderedText) ?? "";
      } catch (error) {
        if (!(error instanceof MetadataMaskError)) throw error;
        diagnostics.push(error.message);
        console.warn("Metadata mask could not be resolved", {
          pageId,
          language,
          reason: error.message,
        });
        return fallback;
      }
    }
    async function readImage(value: string | null | undefined) {
      const url = absoluteHttpUrl(await text(value), canonical);
      return url ? (context.resolvedImage(url) ?? { url }) : undefined;
    }

    const primaryTitle = await text(primary?.title);
    const primaryDescription = await text(primary?.description);
    const environmentTitle = plainText(NEXT_PUBLIC_HOST_METADATA_TITLE);
    const environmentDescription = plainText(
      NEXT_PUBLIC_HOST_METADATA_DESCRIPTION,
    );
    const siteTitle = primaryTitle ?? environmentTitle;
    const pageSeo = page.metadata?.seo;
    async function searchText(
      field: "title" | "description",
      placeholder: "Page" | "Description",
      primaryValue?: string,
      environmentValue?: string,
    ): Promise<{ value?: string; source?: SeoTextSource }> {
      const selectedValue = await text(selected?.[field]);
      if (selectedValue !== undefined) {
        return { value: selectedValue, source: "metadata" };
      }
      const localized = plainText(pageSeo?.[field]?.[language]);
      if (localized) {
        return { value: localized, source: "page-seo" };
      }
      const pageValue =
        page[field] === `[host.pages.metadata.seo.${field}]`
          ? await text(page[field])
          : meaningfulPageText(page[field], placeholder);
      if (pageValue) {
        return { value: pageValue, source: "page-field" };
      }
      if (primaryValue !== undefined) {
        return { value: primaryValue, source: "primary" };
      }
      if (environmentValue) {
        return { value: environmentValue, source: "environment" };
      }
      return {};
    }
    const searchTitle = await searchText(
      "title",
      "Page",
      primaryTitle,
      environmentTitle,
    );
    const searchDescription = await searchText(
      "description",
      "Description",
      primaryDescription,
      environmentDescription,
    );
    let title = searchTitle.value;
    let description = searchDescription.value;
    const pagination = Object.entries(page.routeParams || {}).find(([key]) =>
      key.includes(":pagination:"),
    )?.[1];
    if (pagination && /^\d+$/.test(pagination) && Number(pagination) > 1) {
      const label =
        language === "ru" ? `Страница ${pagination}` : `Page ${pagination}`;
      if (title) title = `${title} — ${label}`;
      if (description) description = `${description} ${label}.`;
    }
    let image = directCover?.image;
    let coverSource: ISeoCoverSource | undefined = directCover?.source;
    if (!image) {
      image = await readImage(selected?.opengraphImage);
      if (image) {
        coverSource = { kind: "metadata-mask" };
      }
    }
    if (!image && selected && selected.id !== "preview") {
      image = await context.metadataImage(selected);
      if (image) {
        coverSource = { kind: "metadata-file" };
      }
    }
    if (!image && primary) {
      image = await context.metadataImage(primary);
      if (image) {
        coverSource = { kind: "primary-file" };
      }
    }
    if (!image) {
      image = await readImage(primary?.opengraphImage);
      if (image) {
        coverSource = { kind: "primary-mask" };
      }
    }
    const explicitTwitterImage = directCover
      ? undefined
      : await readImage(selected?.twitterImage);
    const twitterImage = explicitTwitterImage || image;
    const twitterCoverSource: ISeoCoverSource | undefined = explicitTwitterImage
      ? { kind: "twitter-mask" }
      : coverSource;
    if (!image) diagnostics.push("No social cover is configured for this page");
    const twitterSite = await text(
      selected?.twitterSite,
      await text(primary?.twitterSite),
    );
    const twitterCreator = await text(
      selected?.twitterCreator,
      await text(primary?.twitterCreator),
    );
    const opengraphLocale = await text(selected?.opengraphLocale);
    const author = await text(selected?.author, await text(primary?.author));
    const pageKeywords = pageSeo?.keywords?.[language]
      ?.map((keyword) => plainText(keyword))
      .filter(Boolean)
      .join(", ");
    const keywordsText = await text(
      selected?.keywords,
      pageKeywords || (await text(primary?.keywords, undefined, true)),
      true,
    );
    const keywords = [
      ...new Set(
        (keywordsText || "")
          .split(",")
          .map((keyword) => keyword.trim())
          .filter(Boolean),
      ),
    ];
    const twitterCard =
      (selected?.twitterCard || primary?.twitterCard) === "summary" ||
      !twitterImage
        ? "summary"
        : "summary_large_image";
    const icon = absoluteHttpUrl(
      NEXT_PUBLIC_HOST_METADATA_ICON,
      NEXT_PUBLIC_HOST_SERVICE_URL,
    );
    function socialText(
      value: string | null | undefined,
      mask: string | null | undefined,
      searchValue: string | undefined,
    ) {
      if (value === null) {
        return searchValue;
      }
      return plainText(value) || text(mask, searchValue);
    }
    const [
      openGraphTitle,
      openGraphDescription,
      twitterTitle,
      twitterDescription,
    ] = await Promise.all([
      socialText(
        pageSeo?.openGraph?.title?.[language],
        selected?.opengraphTitle,
        title,
      ),
      socialText(
        pageSeo?.openGraph?.description?.[language],
        selected?.opengraphDescription,
        description,
      ),
      socialText(
        pageSeo?.twitter?.title?.[language],
        selected?.twitterTitle,
        title,
      ),
      socialText(
        pageSeo?.twitter?.description?.[language],
        selected?.twitterDescription,
        description,
      ),
    ]);
    const metadata: ISeoMetadata = {
      ...base,
      title,
      description,
      ...(author ? { authors: [{ name: author }] } : {}),
      ...(keywords.length ? { keywords } : {}),
      ...(icon ? { icons: [{ url: icon }] } : {}),
      openGraph: {
        title: openGraphTitle,
        description: openGraphDescription,
        type: selected?.opengraphType === "article" ? "article" : "website",
        url:
          absoluteHttpUrl(await text(selected?.opengraphUrl), canonical) ||
          canonical,
        siteName: await text(
          selected?.opengraphSiteName,
          await text(primary?.opengraphSiteName, siteTitle),
        ),
        ...(opengraphLocale ? { locale: opengraphLocale } : {}),
        ...(image ? { images: [image] } : {}),
      },
      twitter: {
        card: twitterCard,
        title: twitterTitle,
        description: twitterDescription,
        ...(twitterSite ? { site: twitterSite } : {}),
        ...(twitterCreator ? { creator: twitterCreator } : {}),
        ...(twitterImage ? { images: [twitterImage] } : {}),
      },
    };
    const structuredData: Record<string, unknown>[] =
      indexable && title
        ? [
            {
              "@context": "https://schema.org",
              "@type": "WebPage",
              "@id": canonical + "#page",
              url: canonical,
              name: title,
              ...(description ? { description } : {}),
              ...(image ? { image: image.url } : {}),
              inLanguage: language,
            },
          ]
        : [];
    const sources: IPageSeoSources | undefined = props.pagePreview
      ? {
          ...(selected && {
            metadata: {
              id: selected.id,
              title: selected.title,
              description: selected.description,
              opengraphTitle: selected.opengraphTitle,
              opengraphDescription: selected.opengraphDescription,
              opengraphImage: selected.opengraphImage,
              twitterTitle: selected.twitterTitle,
              twitterDescription: selected.twitterDescription,
              twitterImage: selected.twitterImage,
            },
          }),
          title: searchTitle.source,
          description: searchDescription.source,
          cover: coverSource,
          twitterCover: twitterCoverSource,
        }
      : undefined;
    return {
      metadata,
      structuredData,
      diagnostics,
      ...(sources && { sources }),
    };
  }

  async generate(props: IGeneratePageSeoProps): Promise<IPageSeoResult> {
    const route = resolveSeoRoute(
      props.url,
      internationalization.languages.map(({ code }) => code),
      props.language || internationalization.defaultLanguage.code,
    );
    return this.assemble({
      ...props,
      url: route.pathname,
      language: props.language || route.language,
    });
  }

  /** A concrete URL supplies locale; a bare path uses the configured default. */
  async resolve(url: string): Promise<IResolvedPageSeo> {
    const route = resolveSeoRoute(
      url,
      internationalization.languages.map(({ code }) => code),
      internationalization.defaultLanguage.code,
    );
    const records = new Map<string, IRouteRecord>();
    const page = await this.pages.findByUrl({ url: route.pathname }, records);
    if (!page) {
      notFound();
    }
    const seo = await this.assemble(
      {
        url: route.pathname,
        language: route.language,
        page,
        options: { cache: "no-store" },
      },
      records,
    );
    return { page, ...seo };
  }

  async preview(props: ISeoPreviewProps): Promise<IPageSeoResult> {
    const route = resolveSeoRoute(
      props.url,
      internationalization.languages.map(({ code }) => code),
      internationalization.defaultLanguage.code,
    );
    const records = new Map<string, IRouteRecord>();
    const page = props.page
      ? await this.pages.previewByUrl(
          { url: route.pathname, page: props.page },
          records,
        )
      : await this.pages.findByUrl({ url: route.pathname }, records);
    if (
      !page ||
      (!props.page && ["hidden", "draft", "redirect"].includes(page.variant))
    ) {
      notFound();
    }
    if (props.page && page.id !== props.page.id) {
      notFound();
    }
    return this.assemble(
      {
        url: route.pathname,
        language: route.language,
        page,
        pagePreview: !!props.page,
        metadataDraft: props.metadata,
        options: { cache: "no-store" },
      },
      records,
    );
  }
}
