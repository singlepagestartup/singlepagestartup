"use client";

import { actions, IFindByIdProps } from "@sps/shared-frontend-api";
import { readQuery } from "..";
import { consistencyPrincipal } from "../../../consistency";

export interface IQueryProps<T> {
  id: IFindByIdProps["id"];
  params?: IFindByIdProps["params"];
  options?: IFindByIdProps["options"];
  principalId?: string;
  silent?: boolean;
  host: string;
  route: string;
  cb?: (data: T | undefined) => void;
}

export function query<T>(props: IQueryProps<T>) {
  return readQuery<T | undefined>(props, async (options) => {
    if (props.principalId !== undefined) {
      const bearer = new Headers(options.headers).get("Authorization");
      const principal = consistencyPrincipal(bearer?.slice(7) ?? "");
      if (
        !props.principalId ||
        (principal !== props.principalId &&
          !principal.startsWith(`${props.principalId}:`))
      )
        return undefined;
    }
    return actions.findById<T>({
      id: props.id,
      host: props.host,
      route: props.route,
      params: props.params,
      options,
    });
  });
}
