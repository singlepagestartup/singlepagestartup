import type { ISpsComponentBase } from "@sps/ui-adapter";
import type { IProps, IResult } from "@sps/rbac/models/subject/sdk/client";
import type { ReactNode } from "react";

export const variant =
  "me-ecommerce-module-store-crm-module-task-count" as const;
export interface IComponentProps extends ISpsComponentBase {
  variant: typeof variant;
  isServer: false;
  apiProps: Pick<
    IProps["IEcommerceModuleStoreFindByIdCrmModuleTaskCountProps"],
    "id" | "ecommerceModuleStoreId"
  >;
}

export interface IComponentPropsExtended extends IComponentProps {
  data?: IResult["IEcommerceModuleStoreFindByIdCrmModuleTaskCountResult"];
  pending: boolean;
  failure?: ReactNode;
}
