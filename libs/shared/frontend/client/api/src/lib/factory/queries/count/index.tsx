"use client";

import { actions, ICountProps } from "@sps/shared-frontend-api";
import { readQuery } from "..";

export interface IQueryProps {
  params?: ICountProps["params"];
  options?: ICountProps["options"];
  host: string;
  route: string;
  cb?: (data: number | undefined) => void;
}

export function query(props: IQueryProps) {
  return readQuery<number | undefined>(props, (options) =>
    actions.count({
      host: props.host,
      route: props.route,
      params: props.params,
      options,
    }),
  );
}
