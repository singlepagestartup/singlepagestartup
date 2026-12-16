import {
  clientHost,
  serverHost,
  route,
  type IModel,
} from "@sps/rbac/models/subject/sdk/model";
import {
  type NextRequestOptions,
  responsePipe,
  transformResponseItem,
} from "@sps/shared-utils";
import { PHASE_PRODUCTION_BUILD } from "next/constants";

export interface IProps {
  host?: string;
  catchErrors?: boolean;
  onUnauthorized?: () => void;
  options?: Partial<NextRequestOptions>;
}

export type IResult = (IModel & { authenticated: boolean }) | undefined;

export async function action(props: IProps): Promise<IResult> {
  const productionBuild = process.env.NEXT_PHASE === PHASE_PRODUCTION_BUILD;

  const { options, host = serverHost } = props;

  const requestedBase = host.replace(/\/$/, "");
  const apiBase = [serverHost, clientHost]
    .map((base) => base.replace(/\/$/, ""))
    .find((base) => base === requestedBase);
  if (!apiBase) {
    throw new Error("Validation error. Expected a configured API host");
  }

  const headers = new Headers(options?.headers);
  headers.set("Cache-Control", "no-store");
  const requestOptions: NextRequestOptions = {
    credentials: "include",
    ...options,
    method: "GET",
    redirect: "error",
    headers,
    cache: "no-store",
    next: { ...options?.next, revalidate: 0, cache: "no-store" },
  };

  const res = await fetch(
    `${apiBase}${route}/authentication/me`,
    requestOptions,
  );

  const json = await responsePipe<{ data: IResult }>({
    res,
    catchErrors: props.catchErrors || productionBuild,
    onUnauthorized: props.onUnauthorized,
  });

  if (!json) {
    return;
  }

  const transformedData = transformResponseItem<IResult>(json);

  return transformedData;
}
