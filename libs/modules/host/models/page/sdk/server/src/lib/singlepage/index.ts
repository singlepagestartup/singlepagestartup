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
  content,
  search,
  findByUrl,
  redirectByUrl,
  invalidateRedirects,
  generate,
  generatePageSeo,
  resolvePageSeo,
  resolveSeo,
  indexingCheck,
  indexingScan,
  indexingPageFind,
  indexingSubmit,
  previewSeo,
  urls,
  urlSegmentValue,
};
