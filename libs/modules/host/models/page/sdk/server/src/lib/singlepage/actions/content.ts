import {
  pageContentResponseSchema,
  route,
  serverHost,
  type IPageContentResult,
} from "@sps/host/models/page/sdk/model";
import { responsePipe } from "@sps/shared-utils";

interface IPageContentProps {
  url: string;
  signal?: AbortSignal;
}

export async function action({
  url,
  signal = AbortSignal.timeout(8_000),
}: IPageContentProps): Promise<IPageContentResult | undefined> {
  const query = new URLSearchParams({ url });
  const res = await fetch(`${serverHost}${route}/content?${query}`, {
    cache: "no-store",
    credentials: "omit",
    headers: { "Cache-Control": "no-store" },
    redirect: "error",
    signal,
  });

  if ([401, 403, 404].includes(res.status)) {
    return undefined;
  }

  const envelope = await responsePipe<unknown>({ res });
  return pageContentResponseSchema.parse(envelope).data;
}
