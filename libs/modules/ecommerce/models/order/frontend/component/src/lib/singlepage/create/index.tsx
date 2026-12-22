import { Provider } from "@sps/ecommerce/models/order/sdk/client";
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
        successCallback: props.successCallback,
        skeleton: props.skeleton ?? <Skeleton />,
      }}
    />
  );
}
