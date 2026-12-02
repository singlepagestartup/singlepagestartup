import { Component as Loading } from "../loading";
import {
  Provider,
  api as clientApi,
} from "@sps/blog/models/category/sdk/client";
import { api as serverApi } from "@sps/blog/models/category/sdk/server";
import { IComponentProps } from "./interface";
import { Component as ParentComponent } from "@sps/shared-frontend-components/singlepage/default";
import { Component as ChildComponent } from "./Component";

export function Component(props: IComponentProps) {
  return (
    <ParentComponent
      Skeleton={
        <Loading
          language={props.language}
          isServer={props.isServer}
          variant="loading"
        />
      }
      Component={ChildComponent as any}
      Provider={Provider}
      clientApi={clientApi}
      serverApi={serverApi}
      {...props}
    />
  );
}
