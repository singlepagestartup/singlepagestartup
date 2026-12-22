import type { IComponentProps as IHiddenComponentProps } from "@sps/shared-frontend-components/singlepage/hidden/interface";
import type { IComponentProps as ICardProps } from "./admin-v2/card/interface";
import type { IComponentProps as IDetailsProps } from "./admin-v2/details/interface";
import type { IComponentProps as ISidebarItemProps } from "./admin-v2/sidebar-item/interface";
import type { IComponentProps as ITableProps } from "./admin-v2/table/interface";

import type { IComponentProps as IFormProps } from "./admin-v2/form/interface";

import type { IComponentProps as ISelectInputProps } from "./admin-v2/select-input/interface";

export type IComponentProps =
  | IHiddenComponentProps
  | ICardProps
  | IDetailsProps
  | ISidebarItemProps
  | ITableProps
  | IFormProps
  | ISelectInputProps;
