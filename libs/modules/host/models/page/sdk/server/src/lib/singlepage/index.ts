import {
  action as generate,
  generatePageSeo,
  resolvePageSeo,
} from "./actions/generate";
import { preview as previewSeo, resolveSeo } from "./actions/seo";
export type { IGeneratePageSeoProps, IPageSeoResult } from "./actions/generate";
import { factory } from "@sps/shared-frontend-server-api";
import {
  action as findByUrl,
  redirectByUrl,
  invalidateRedirects,
} from "./actions/find-by-url";
import {
  indexingCheck,
  indexingScan,
  indexingPageFind,
  indexingSubmit,
  type IIndexingProps,
  type IIndexingPageFindProps,
  type IIndexingSubmitProps,
} from "./actions/indexing";
import { action as content } from "./actions/content";
import { action as search } from "./actions/search";
import { action as urls } from "./actions/urls";
import { action as urlSegmentValue } from "./actions/url-segment-value";
import {
  IModel,
  serverHost,
  route,
  query,
} from "@sps/host/models/page/sdk/model";

export type IProps = {
  IIndexingCheckProps: IIndexingProps;
  IIndexingScanProps: IIndexingProps;
  IIndexingPageFindProps: IIndexingPageFindProps;
  IIndexingSubmitProps: IIndexingSubmitProps;
};

export type IResult = {
  IIndexingCheckResult: Awaited<ReturnType<typeof indexingCheck>>;
  IIndexingScanResult: Awaited<ReturnType<typeof indexingScan>>;
  IIndexingPageFindResult: Awaited<ReturnType<typeof indexingPageFind>>;
  IIndexingSubmitResult: Awaited<ReturnType<typeof indexingSubmit>>;
};

export interface Params {
  url?: string | string[];
}

export const api = {
  ...factory<IModel>({
    route,
    host: serverHost,
    params: query,
  }),
  /** @summary Read public page content for a URL, including its resolved page data. */
  content,
  /** @summary Search public page content by text and return matching results. */
  search,
  /** @summary Resolve a URL to a Host page and its route parameters. */
  findByUrl,
  /** @summary Look up a public redirect for a URL without forwarding visitor credentials. */
  redirectByUrl,
  /** @summary Invalidate cached redirects by tag or path in the Host runtime after redirect changes. */
  invalidateRedirects,
  /** @summary Build Next.js metadata for a URL using the selected language and optional page or draft metadata. */
  generate,
  /** @summary Generate the page SEO result for a concrete URL that may already include a language prefix. */
  generatePageSeo,
  /**
   * @summary Verify public search and link preview metadata for a localized page path, including Open Graph, Twitter and structured data. Use the actual public path. For a standard blog article use /ru/blog/articles/{slug} or /en/blog/articles/{slug}.
   * @mcpReadOnly
   */
  resolvePageSeo,
  /** @summary Resolve a page's SEO settings for a URL using the saved configuration. */
  resolveSeo,
  /** @summary Check search engine DNS verification, the IndexNow key and the current indexing scan status. */
  indexingCheck,
  /** @summary Start an indexing scan to detect new or changed URLs and report scan progress. */
  indexingScan,
  /** @summary Search page URLs for the indexing panel and return a page of matches with the total. */
  indexingPageFind,
  /** @summary Submit eligible URLs to IndexNow and report which were submitted, skipped or deferred. */
  indexingSubmit,
  /** @summary Preview SEO for a URL with optional draft metadata without saving the page. */
  previewSeo,
  /** @summary List page URLs with their page IDs and variants. Optionally limit the results to indexable pages. */
  urls,
  /** @summary Extract a named route segment from a page URL. Return null if it is absent. */
  urlSegmentValue,
};
