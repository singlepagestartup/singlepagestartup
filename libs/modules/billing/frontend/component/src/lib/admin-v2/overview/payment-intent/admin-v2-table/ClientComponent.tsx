"use client";

import { Component as ParentComponent } from "@sps/billing/models/payment-intent/frontend/component";
import { isAdminRoute } from "@sps/shared-frontend-client-utils";
import { IComponentProps } from "./interface";
import { Component as AdminForm } from "../admin-v2-form";

export function Component(props: IComponentProps) {
  const isActive = isAdminRoute(props.url, "billing", "payment-intent");

  if (!isActive) {
    return null;
  }

  return (
    <div className="flex flex-col gap-3">
      <h1 className="text-3xl font-bold tracking-tight capitalize">
        Payment Intent
      </h1>

      <ParentComponent
        language={props.language}
        isServer={false}
        variant="admin-v2-table"
        adminForm={(adminProps) => {
          return (
            <AdminForm
              language={props.language}
              isServer={false}
              data={adminProps.data}
              variant="admin-v2-form"
            />
          );
        }}
      />
    </div>
  );
}
