"use server";

import "server-only";

import { api as channelApi } from "@sps/broadcast/models/channel/sdk/server";
import { Component as ParentReader } from "@sps/shared-frontend-components/singlepage/find-by-id/server";
import type { IServerReaderProps } from "@sps/shared-frontend-components/singlepage/find-by-id/interface";
import type { IModel } from "./interface";

export async function Component(props: IServerReaderProps<IModel>) {
  return <ParentReader {...props} api={channelApi} />;
}
