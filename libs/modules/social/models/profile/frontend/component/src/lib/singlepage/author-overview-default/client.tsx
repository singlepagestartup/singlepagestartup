"use client";

import { api as profileApi } from "@sps/social/models/profile/sdk/client";
import { Component as ChildComponent } from "./Component";
import type { IComponentProps } from "./interface";

export default function Client(props: IComponentProps) {
  const query = profileApi.authorFindById({
    id: props.profileId ?? "",
    options: props.apiProps?.options,
    reactQueryOptions: { enabled: !!props.profileId },
  });
  if (!props.profileId) return null;
  if (query.isPending) return props.skeleton;
  if (query.isError && !query.data) throw query.error;
  if (!query.data) return null;
  return <ChildComponent {...props} data={query.data} />;
}
