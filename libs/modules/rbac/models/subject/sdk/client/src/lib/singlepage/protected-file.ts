"use client";

import { clientHost } from "@sps/rbac/models/subject/sdk/model";
import { api } from "@sps/rbac/models/subject/sdk/server";
import { saturateHeaders } from "@sps/shared-frontend-client-utils";

type IRequest = Parameters<typeof api.protectedFileContent>[0];

function authorized(props: IRequest): IRequest {
  return {
    ...props,
    host: props.host ?? clientHost,
    options: {
      ...props.options,
      headers: saturateHeaders(props.options?.headers),
    },
  };
}

export function protectedFileContent(props: IRequest) {
  return api.protectedFileContent(authorized(props));
}

export function protectedFileContentHeaders(props: IRequest) {
  return api.protectedFileContentHeaders(authorized(props));
}
