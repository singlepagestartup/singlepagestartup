import {
  route,
  serverHost,
  type IResolvedPageSeo,
  type IPageSeoResult,
  type ISeoPreviewProps,
} from "@sps/host/models/page/sdk/model";
import {
  consistencyRequestOptions,
  responsePipe,
  transformResponseItem,
  type NextRequestOptions,
} from "@sps/shared-utils";
import QueryString from "qs";

export interface IResolveSeoProps {
  /** Concrete pathname; a locale prefix selects presentation language. */
  url: string;
  options?: Partial<NextRequestOptions>;
}

export async function resolveSeo(
  props: IResolveSeoProps,
): Promise<IResolvedPageSeo> {
  const url = `${serverHost}${route}/seo?${QueryString.stringify({ url: props.url }, { encodeValuesOnly: true })}`;
  const res = await fetch(
    url,
    await consistencyRequestOptions(url, {
      ...props.options,
      next: {
        ...props.options?.next,
        tags: [route, ...(props.options?.next?.tags || [])],
      },
    }),
  );
  const result = await responsePipe<{ data: IResolvedPageSeo }>({ res });
  return transformResponseItem<IResolvedPageSeo>(result);
}

export async function preview(
  props: ISeoPreviewProps & { options?: Partial<NextRequestOptions> },
): Promise<IPageSeoResult> {
  const { options, ...draft } = props;
  const path = props.page ? "seo-preview/page" : "seo-preview";
  const headers = new Headers(options?.headers);
  headers.set("Content-Type", "application/json");
  const res = await fetch(`${serverHost}${route}/${path}`, {
    ...options,
    method: "POST",
    headers,
    body: JSON.stringify(draft),
    cache: "no-store",
  });
  const result = await responsePipe<{ data: IPageSeoResult }>({ res });
  return transformResponseItem<IPageSeoResult>(result);
}
