"use client";
import { isAdminRoute } from "@sps/shared-frontend-client-utils";
import { AdminV2Overview } from "@sps/rbac/frontend/component";
import type { IComponentProps } from "./interface";
export function Component(props: IComponentProps) {
  if (!isAdminRoute(props.url, "rbac")) {
    return null;
  }
  return (
    <AdminV2Overview
      language={props.language}
      isServer={false}
      url={props.url}
      showExecutions={props.showExecutions}
      executionId={props.executionId}
      executionListHref={props.executionListHref}
      executionHref={props.executionHref}
      billingModuleTransactionHref={props.billingModuleTransactionHref}
    />
  );
}
