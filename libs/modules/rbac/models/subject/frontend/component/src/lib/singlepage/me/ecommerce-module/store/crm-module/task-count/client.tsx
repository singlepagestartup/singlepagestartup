"use client";
import "client-only";
import { api } from "@sps/rbac/models/subject/sdk/client";
import { CountFailure } from "../../CountFailure";
import { Component as ChildComponent } from "./Component";
import type { IComponentProps } from "./interface";

export function Component(props: IComponentProps) {
  const query = api.ecommerceModuleStoreFindByIdCrmModuleTaskCount(
    props.apiProps,
  );
  return (
    <ChildComponent
      {...props}
      data={query.data}
      pending={query.isPending}
      failure={
        query.isError && (
          <CountFailure
            language={props.language}
            error={query.error}
            retrying={query.isFetching}
            onRetry={() => void query.refetch()}
          />
        )
      }
    />
  );
}
