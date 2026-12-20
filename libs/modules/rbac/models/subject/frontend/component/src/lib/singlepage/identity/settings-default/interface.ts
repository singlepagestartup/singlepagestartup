import type { api } from "@sps/rbac/models/subject/sdk/client";
export { type IModel } from "@sps/rbac/models/subject/sdk/model";
import { IModel } from "@sps/rbac/models/subject/sdk/model";
import {
  IComponentProps as IParentComponentProps,
  IComponentPropsExtended as IParentComponentPropsExtended,
} from "@sps/shared-frontend-components/singlepage/default/interface";

export const variant = "identity-settings-default" as const;

export interface IComponentProps extends IParentComponentProps<
  IModel,
  typeof variant
> {}

export interface IComponentPropsExtended extends IParentComponentPropsExtended<
  IModel,
  typeof variant,
  IComponentProps
> {}

export interface IClientComponentProps extends IComponentPropsExtended {
  methods: Pick<
    ReturnType<typeof api.identityFind>,
    "data" | "isPending" | "isError" | "refetch"
  >;
}
