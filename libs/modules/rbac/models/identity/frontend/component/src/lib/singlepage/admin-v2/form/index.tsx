import {
  Provider,
  api as clientApi,
} from "@sps/rbac/models/identity/sdk/client";
import { api as serverApi } from "@sps/rbac/models/identity/sdk/server";
import type { IComponentProps, IModel } from "./interface";
import { Component as ParentComponent } from "@sps/shared-frontend-components/singlepage/admin-v2/form";
import { Component as ChildComponent } from "./Component";
import { ProviderDetails } from "./ProviderDetails";

export function Component(props: IComponentProps) {
  if (props.providerIdentity && props.data?.id) {
    return (
      <ProviderDetails
        id={props.data.id}
        language={props.language}
        relationSections={props.relationSections}
      />
    );
  }

  return (
    <ParentComponent
      Component={ChildComponent}
      Provider={Provider}
      clientApi={clientApi}
      serverApi={serverApi}
      {...props}
      data={props.data as IModel | undefined}
    />
  );
}
