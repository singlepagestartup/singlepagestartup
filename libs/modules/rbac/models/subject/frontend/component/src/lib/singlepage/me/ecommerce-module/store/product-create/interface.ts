import type { ISpsComponentBase } from "@sps/ui-adapter";
import type {
  IModel,
  IStoreProductCreate,
} from "@sps/rbac/models/subject/sdk/model";
import type { IResult } from "@sps/rbac/models/subject/sdk/client";
import type { ReactNode } from "react";

export const variant = "me-ecommerce-module-store-product-create" as const;
export interface IComponentProps extends ISpsComponentBase {
  variant: typeof variant;
  isServer: false;
  language: string;
  dataSource: "props";
  data: IModel;
  ecommerceModuleStoreId: string;
  children: (input: IComponentPropsExtended) => ReactNode;
}
export interface IComponentPropsExtended {
  currencies: IResult["IEcommerceModuleStoreFindByIdCurrencyFindResult"];
  pending: boolean;
  failed: boolean;
  retry: () => void;
  saving: boolean;
  create: (input: {
    data: IStoreProductCreate;
    images: File[];
  }) => Promise<IResult["IEcommerceModuleStoreFindByIdProductCreateResult"]>;
}
