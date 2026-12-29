import { IComponentProps as IHiddenComponentProps } from "@sps/shared-frontend-components/singlepage/hidden/interface";
import type { IComponentProps as IAuthorListDefault } from "./author-list-default/interface";
import type { IComponentProps as IAuthorOverviewDefault } from "./author-overview-default/interface";
import type { IComponentProps as IChatOverviewDefault } from "./chat/overview/default/interface";
import { IComponentProps as IAdminV2SidebarItemComponentProps } from "./admin-v2/sidebar-item/interface";
import { IComponentProps as IAdminV2CardComponentProps } from "./admin-v2/card/interface";
import { IComponentProps as IAdminV2FormComponentProps } from "./admin-v2/form/interface";
import { IComponentProps as IAdminV2SelectInputComponentProps } from "./admin-v2/select-input/interface";
import { IComponentProps as IAdminV2TableComponentProps } from "./admin-v2/table/interface";
import { IComponentProps as IAdminV2TableRowComponentProps } from "./admin-v2/table-row/interface";
import { IComponentProps as IProfileOverviewDefaultComponentProps } from "./profile/overview/default/interface";
import { IComponentProps as IChatListDefaultComponentProps } from "./chat/list/default/interface";
import { IComponentProps as IAdminSelectInputComponentProps } from "./admin/select-input/interface";
import { IComponentProps as IAdminTableComponentProps } from "./admin/table/interface";
import { IComponentProps as IAdminFormComponentProps } from "./admin/form/interface";
import { IComponentProps as IAdminTableRowComponentProps } from "./admin/table-row/interface";
import { IComponentProps as IFindComponentProps } from "./find/interface";
import type { IComponentProps as IFindByIdComponentProps } from "./find-by-id/interface";
import { IComponentProps as IDefaultComponentProps } from "./default/interface";

export type IComponentProps =
  | IHiddenComponentProps
  | IAuthorListDefault
  | IAuthorOverviewDefault
  | IChatOverviewDefault
  | IProfileOverviewDefaultComponentProps
  | IChatListDefaultComponentProps
  | IAdminSelectInputComponentProps
  | IAdminTableComponentProps
  | IAdminFormComponentProps
  | IAdminTableRowComponentProps
  | IFindComponentProps
  | IFindByIdComponentProps
  | IDefaultComponentProps
  | IAdminV2SidebarItemComponentProps
  | IAdminV2CardComponentProps
  | IAdminV2FormComponentProps
  | IAdminV2SelectInputComponentProps
  | IAdminV2TableComponentProps
  | IAdminV2TableRowComponentProps
  | never;
