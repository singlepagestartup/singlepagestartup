import { Provider, api as clientApi } from "@sps/blog/models/widget/sdk/client";
import { api as serverApi } from "@sps/blog/models/widget/sdk/server";
import { Component as ParentComponent } from "@sps/shared-frontend-components/singlepage/default";
import { Component as Client } from "./client";
import type {
  IComponentProps,
  IComponentPropsExtended,
  IModel,
} from "./interface";
import { Skeleton } from "./Skeleton";
export function Component(props: IComponentProps) {
  return (
    <ParentComponent<IModel, IComponentProps["variant"], IComponentProps>
      Component={RenderClientPagination}
      Provider={Provider}
      clientApi={clientApi}
      serverApi={serverApi}
      {...props}
      Skeleton={<Skeleton />}
    />
  );
}

function RenderClientPagination(props: IComponentPropsExtended) {
  return (
    <Client
      variant={props.variant}
      data={props.data}
      language={props.language}
      className={props.className}
      renderAuthor={props.isServer ? undefined : props.renderAuthor}
    />
  );
}
