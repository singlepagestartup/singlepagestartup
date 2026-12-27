"use client";

import { actions, IFindProps } from "@sps/shared-frontend-api";
import { readQuery } from "..";

export interface IQueryProps<T> {
  metadataOnly?: IFindProps["metadataOnly"];
  params?: IFindProps["params"];
  options?: IFindProps["options"];
  host: string;
  route: string;
  cb?: (data: T[] | undefined) => void;
  silent?: boolean;
  silentErrorStatuses?: readonly number[];
}

export function query<T>(props: IQueryProps<T>) {
  return readQuery<T[] | undefined>(props, (options) =>
    actions.find<T>({
      host: props.host,
      route: props.route,
      metadataOnly: props.metadataOnly,
      params: props.params,
      options,
    }),
  );
}
