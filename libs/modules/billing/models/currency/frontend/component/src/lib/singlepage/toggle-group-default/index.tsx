import {
  Provider,
  api as clientApi,
} from "@sps/billing/models/currency/sdk/client";
import { api as serverApi } from "@sps/billing/models/currency/sdk/server";
import { Component as ParentComponent } from "@sps/shared-frontend-components/singlepage/find";
import { Component as ChildComponent } from "./Component";
import { Component as Skeleton } from "./Skeleton";
import type { IComponentProps, IModel } from "./interface";

export function Component(props: IComponentProps) {
  const skeleton = props.skeleton ?? <Skeleton />;

  return (
    <ParentComponent<IModel, IComponentProps["variant"]>
      Provider={Provider}
      clientApi={clientApi}
      serverApi={serverApi}
      language={props.language}
      isServer={props.isServer}
      variant={props.variant}
      apiProps={props.apiProps}
      dataSource={props.dataSource}
      data={props.data}
      keepDataWhileFetching={props.keepDataWhileFetching}
      skeleton={skeleton}
    >
      {({ data }) =>
        data ? (
          <ChildComponent
            language={props.language}
            isServer={props.isServer}
            variant={props.variant}
            className={props.className}
            form={props.form}
            formFieldName={props.formFieldName}
            label={props.label}
            data={data}
          />
        ) : (
          skeleton
        )
      }
    </ParentComponent>
  );
}
