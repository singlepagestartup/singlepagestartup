"use server";
import "server-only";

import { api as profileApi } from "@sps/social/models/profile/sdk/server";
import { Component as ChildComponent } from "./Component";
import type { IComponentProps } from "./interface";

export default async function Server(props: IComponentProps) {
  if (!props.profileId) return null;
  const data = await profileApi.authorFindById({
    id: props.profileId,
    options: { ...props.apiProps?.options, credentials: "omit" },
  });
  if (!data) return null;
  return <ChildComponent {...props} data={data} />;
}
