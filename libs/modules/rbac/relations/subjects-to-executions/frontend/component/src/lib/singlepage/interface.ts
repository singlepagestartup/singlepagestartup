import type { IComponentProps as IHiddenComponentProps } from "@sps/shared-frontend-components/singlepage/hidden/interface";
import type { IComponentProps as IFindComponentProps } from "./find/interface";

import type { IComponentProps as IAdminV2FormComponentProps } from "./admin-v2/form/interface";
import type { IComponentProps as IAdminV2TableComponentProps } from "./admin-v2/table/interface";

export type IComponentProps =
  | IHiddenComponentProps
  | IFindComponentProps
  | IAdminV2FormComponentProps
  | IAdminV2TableComponentProps;
