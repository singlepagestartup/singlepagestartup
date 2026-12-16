import { Provider } from "@sps/social/models/profile/sdk/client";
import { Component as ParentComponent } from "@sps/shared-frontend-components/singlepage/reader";
import { Component as ChildComponent } from "./Component";
import type { IComponentProps } from "./interface";
import { Skeleton } from "./Skeleton";
import Client from "./client";
import Server from "./server";

export function Component(props: IComponentProps) {
  if (props.dataSource === "props" && props.data) {
    return (
      <ParentComponent
        dataSource="props"
        Component={ChildComponent}
        componentProps={{ ...props, data: props.data }}
      />
    );
  }
  const profileId = props.data?.id ?? props.profileId;
  if (!profileId) return null;

  return (
    <ParentComponent
      Component={props.isServer ? Server : Client}
      Provider={Provider}
      componentProps={{
        ...props,
        profileId: profileId.toLowerCase(),
        skeleton: props.skeleton ?? <Skeleton />,
      }}
    />
  );
}
