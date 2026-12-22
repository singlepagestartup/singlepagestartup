import type { IModel } from "@sps/rbac/relations/subjects-to-identities/sdk/model";
import type { IComponentProps as IParentComponentProps } from "@sps/shared-frontend-components/singlepage/admin-v2/table/interface";

import type { IAssociationEndpoints } from "../form/interface";

export const variant = "admin-v2-table" as const;

export interface IComponentProps
  extends IParentComponentProps<IModel, typeof variant>, IAssociationEndpoints {
  allowCreate?: boolean;
}

export interface IComponentPropsExtended extends IComponentProps {
  data: readonly IModel[];
  readOnly?: boolean;
}
