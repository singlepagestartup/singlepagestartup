import type { IComponentProps as ICardProps } from "./admin-v2/card/interface";
import type { IComponentProps as IDetailsProps } from "./admin-v2/details/interface";
import type { IComponentProps as ISidebarItemProps } from "./admin-v2/sidebar-item/interface";
import type { IComponentProps as ITableProps } from "./admin-v2/table/interface";

export type IComponentProps =
  ICardProps | IDetailsProps | ISidebarItemProps | ITableProps;
