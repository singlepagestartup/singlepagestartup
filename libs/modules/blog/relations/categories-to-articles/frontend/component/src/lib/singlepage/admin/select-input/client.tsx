"use client";
import "client-only";

import { Component as ChildComponent } from "./Component";
import { Skeleton } from "./Skeleton";
import { Error } from "./Error";
import { IComponentProps, variant, IModel } from "./interface";
import { api } from "@sps/blog/relations/categories-to-articles/sdk/client";
import { Component as ParentComponent } from "@sps/shared-frontend-components/singlepage/admin/select-input/client";

export default function Client(props: IComponentProps) {
  return (
    <ParentComponent<IModel, typeof variant, any, IComponentProps>
      Error={Error}
      Skeleton={<Skeleton />}
      Component={ChildComponent}
      api={api}
      {...props}
    />
  );
}
