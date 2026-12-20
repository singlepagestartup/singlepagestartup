import type { IComponentProps as IHiddenComponentProps } from "@sps/shared-frontend-components/singlepage/hidden/interface";
import type { IComponentProps as IAdminV2TableComponentProps } from "./admin-v2/table/interface";

import type { IComponentProps as IAdminV2FormComponentProps } from "./admin-v2/form/interface";

export type IComponentProps =
  | IHiddenComponentProps
  | IAdminV2TableComponentProps
  | IAdminV2FormComponentProps;
