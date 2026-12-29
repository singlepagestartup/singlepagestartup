import type { IComponentProps as IServiceProps } from "./service/interface";
import type { IComponentProps as IDeliveryProps } from "./delivery/interface";
import type { IComponentProps as IProductPriceDefaultProps } from "./product-price-default/interface";
import { IComponentProps as IHiddenComponentProps } from "@sps/shared-frontend-components/singlepage/hidden/interface";
import { IComponentProps as IFindComponentProps } from "./find/interface";
import type { IComponentProps as IFindByIdComponentProps } from "./find-by-id/interface";
import { IComponentProps as IAdminTableRowComponentProps } from "./admin/table-row/interface";
import { IComponentProps as IAdminTableComponentProps } from "./admin/table/interface";
import { IComponentProps as IAdminSelectInputComponentProps } from "./admin/select-input/interface";
import { IComponentProps as IAdminFormComponentProps } from "./admin/form/interface";
import { IComponentProps as IAdminV2TableRowComponentProps } from "./admin-v2/table-row/interface";
import { IComponentProps as IAdminV2TableComponentProps } from "./admin-v2/table/interface";
import { IComponentProps as IAdminV2SelectInputComponentProps } from "./admin-v2/select-input/interface";
import { IComponentProps as IAdminV2FormComponentProps } from "./admin-v2/form/interface";
import { IComponentProps as IAdminV2Card } from "./admin-v2/card/interface";
import { IComponentProps as IAdminV2SidebarItem } from "./admin-v2/sidebar-item/interface";
import { IComponentProps as IDefaultComponentProps } from "./default/interface";
import type { IComponentProps as IPrimaryComponentProps } from "./primary/interface";
import { IComponentProps as IOverviewDefaultComponentProps } from "./overview-default/interface";

import type { IComponentProps as IHeaderDefaultProps } from "./header-default/interface";

export type IComponentProps =
  | IHeaderDefaultProps
  | IProductPriceDefaultProps
  | IServiceProps
  | IDeliveryProps
  | IHiddenComponentProps
  | IFindComponentProps
  | IFindByIdComponentProps
  | IAdminTableRowComponentProps
  | IAdminTableComponentProps
  | IAdminSelectInputComponentProps
  | IAdminFormComponentProps
  | IAdminV2TableRowComponentProps
  | IAdminV2TableComponentProps
  | IAdminV2SelectInputComponentProps
  | IAdminV2FormComponentProps
  | IAdminV2Card
  | IAdminV2SidebarItem
  | IDefaultComponentProps
  | IPrimaryComponentProps
  | IOverviewDefaultComponentProps
  | never;
