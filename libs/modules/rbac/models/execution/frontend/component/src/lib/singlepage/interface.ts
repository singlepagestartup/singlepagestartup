import type { IComponentProps as IHiddenComponentProps } from "@sps/shared-frontend-components/singlepage/hidden/interface";
import type { IComponentProps as IAdminV2RecordsComponentProps } from "./admin-v2-records/interface";

import type { IComponentProps as IFormProps } from "./admin-v2/form/interface";

import type { IComponentProps as ISelectInputProps } from "./admin-v2/select-input/interface";

export type IComponentProps =
  | IHiddenComponentProps
  | IAdminV2RecordsComponentProps
  | IFormProps
  | ISelectInputProps;
