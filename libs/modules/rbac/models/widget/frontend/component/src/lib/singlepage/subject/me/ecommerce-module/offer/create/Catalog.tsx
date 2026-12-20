"use client";

import { api as subjectApi } from "@sps/rbac/models/subject/sdk/client";
import { Component as ClientComponent } from "./ClientComponent";
import type { IComponentPropsExtended } from "./interface";

export function Catalog(props: IComponentPropsExtended) {
  const context = subjectApi.ecommerceModuleCatalogContext({
    id: props.subjectId,
  });

  return (
    <ClientComponent
      isServer={false}
      variant={props.variant}
      data={props.data}
      language={props.language}
      ecommerceModuleStoreId={props.ecommerceModuleStoreId}
      subjectId={props.subjectId}
      context={context}
    />
  );
}
