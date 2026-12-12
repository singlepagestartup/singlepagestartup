"use client";

import "client-only";

import { api as channelApi } from "@sps/broadcast/models/channel/sdk/client";
import { Component as ParentReader } from "@sps/shared-frontend-components/singlepage/find-by-id/client";
import type { IClientReaderProps } from "@sps/shared-frontend-components/singlepage/find-by-id/interface";
import type { IModel } from "./interface";

export function Component(props: IClientReaderProps<IModel>) {
  return <ParentReader {...props} api={channelApi} />;
}
