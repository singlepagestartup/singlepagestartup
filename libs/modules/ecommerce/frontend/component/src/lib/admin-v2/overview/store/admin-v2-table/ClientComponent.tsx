"use client";

import { Component as ParentComponent } from "@sps/ecommerce/models/store/frontend/component";
import { isAdminRoute } from "@sps/shared-frontend-client-utils";
import { IComponentProps } from "./interface";
import { Component as AdminForm } from "../admin-v2-form";

export function Component(props: IComponentProps) {
  const isActive = isAdminRoute(props.url, "ecommerce", "store");

  if (!isActive) {
    return null;
  }

  return (
    <div className="flex flex-col gap-3">
      <h1 className="text-3xl font-bold tracking-tight capitalize">Store</h1>

      <ParentComponent
        language={props.language}
        isServer={false}
        variant="admin-v2-table"
        adminForm={(formProps) => {
          return (
            <AdminForm
              language={props.language}
              isServer={false}
              data={formProps.data}
              variant="admin-v2-form"
              billingModuleWalletHref={props.billingModuleWalletHref}
              storeWalletAssignmentsHref={props.storeWalletAssignmentsHref}
            />
          );
        }}
      />
    </div>
  );
}
