import { Provider } from "@sps/rbac/models/subject/sdk/client";
import { Component as Reader } from "@sps/shared-frontend-components/singlepage/reader";
import { Component as ChildComponent } from "./Component";
import type { IComponentProps } from "./interface";
import { Skeleton } from "./Skeleton";

export function Component(props: IComponentProps) {
  return (
    <Reader
      Component={ChildComponent}
      Provider={Provider}
      componentProps={{
        language: props.language,
        isServer: props.isServer,
        variant: props.variant,
        className: props.className,
        data: props.data,
        socialModuleProfile: props.socialModuleProfile,
        onCreate: props.onCreate,
        skeleton: props.skeleton ?? <Skeleton />,
      }}
    />
  );
}
