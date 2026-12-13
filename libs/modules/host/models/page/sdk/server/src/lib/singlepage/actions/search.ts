import {
  pageSearchResponseSchema,
  route,
  serverHost,
  type IPageSearchResult,
} from "@sps/host/models/page/sdk/model";
import { responsePipe } from "@sps/shared-utils";

interface IPageSearchProps {
  q: string;
  signal?: AbortSignal;
}

export async function action({
  q,
  signal = AbortSignal.timeout(8_000),
}: IPageSearchProps): Promise<IPageSearchResult> {
  const query = new URLSearchParams({ q });
  const res = await fetch(`${serverHost}${route}/content?${query}`, {
    cache: "no-store",
    credentials: "omit",
    headers: { "Cache-Control": "no-store" },
    redirect: "error",
    signal,
  });
  const envelope = await responsePipe<unknown>({ res });
  return pageSearchResponseSchema.parse(envelope).data;
}
