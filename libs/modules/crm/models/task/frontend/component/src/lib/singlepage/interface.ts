import type { IComponentProps as ICardComponentProps } from "./admin-v2/card/interface";
import type { IComponentProps as ISidebarItemComponentProps } from "./admin-v2/sidebar-item/interface";
import type { IComponentProps as ITableComponentProps } from "./admin-v2/table/interface";
import type { IComponentProps as IFormComponentProps } from "./admin-v2/form/interface";

export type IComponentProps =
  | ICardComponentProps
  | ISidebarItemComponentProps
  | ITableComponentProps
  | IFormComponentProps;
