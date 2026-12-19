import {
  route,
  serverHost,
  type IPageUrl,
} from "@sps/host/models/page/sdk/model";
import { responsePipe, type NextRequestOptions } from "@sps/shared-utils";

interface IUrlsProps {
  catchErrors?: boolean;
  host?: string;
  signal?: AbortSignal;
  indexableOnly?: boolean;
}

export async function action({
  host = serverHost,
  catchErrors = false,
  signal,
  indexableOnly = false,
}: IUrlsProps) {
  try {
    const options: Partial<NextRequestOptions> = {
      cache: "no-store",
      ...(signal ? { signal } : {}),
    };
    const query = indexableOnly ? "?indexableOnly=true" : "";
    const res = await fetch(`${host}${route}/urls${query}`, options);
    const json = await responsePipe<{ data: { urls: IPageUrl[] } }>({ res });
    if (!Array.isArray(json?.data?.urls)) {
      throw new Error("Invalid page URL enumeration response");
    }
    return json.data.urls.map((entry) => {
      if (typeof entry.url !== "string" || !entry.url.startsWith("/")) {
        throw new Error("Invalid URL in page enumeration response");
      }
      return { ...entry, url: entry.url.split("/").filter(Boolean) };
    });
  } catch (error) {
    if (catchErrors) return undefined;
    throw error;
  }
}
