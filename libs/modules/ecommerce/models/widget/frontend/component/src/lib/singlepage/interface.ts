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
import { IComponentProps as IOrderListDefaultComponentProps } from "./order/list-default/interface";
import { IComponentProps as IProductListDefaultComponentProps } from "./product/list-default/interface";
import { IComponentProps as IProductOverviewDefaultComponentProps } from "./product/overview-default/interface";
import { IComponentProps as ICategoryListDefaultComponentProps } from "./category/list-default/interface";
import { IComponentProps as IStoreListDefaultComponentProps } from "./store/list-default/interface";
import { IComponentProps as ICategoryOverviewDefaultComponentProps } from "./category/overview-default/interface";
import { IComponentProps as IStoreOverviewDefaultComponentProps } from "./store/overview-default/interface";

import type { IComponentProps as IStoreHeaderDefaultProps } from "./store/header-default/interface";

export type IComponentProps =
  | IStoreHeaderDefaultProps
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
  | IOrderListDefaultComponentProps
  | IProductListDefaultComponentProps
  | IProductOverviewDefaultComponentProps
  | ICategoryListDefaultComponentProps
  | ICategoryOverviewDefaultComponentProps
  | IStoreListDefaultComponentProps
  | IStoreOverviewDefaultComponentProps
  | never;
