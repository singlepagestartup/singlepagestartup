import {
  Provider,
  api as clientApi,
} from "@sps/broadcast/relations/channels-to-messages/sdk/client";
import { api as serverApi } from "@sps/broadcast/relations/channels-to-messages/sdk/server";
import { Component as ParentComponent } from "@sps/shared-frontend-components/singlepage/find";
import type { IComponentProps } from "./interface";

export function Component({ set, ...props }: IComponentProps) {
  return (
    <ParentComponent
      Provider={Provider}
      clientApi={clientApi}
      serverApi={serverApi}
      Skeleton={props.skeleton ?? <></>}
      {...props}
      set={props.isServer ? undefined : set}
    />
  );
}
