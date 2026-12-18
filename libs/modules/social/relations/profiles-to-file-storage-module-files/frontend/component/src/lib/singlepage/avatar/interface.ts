import { profileAvatarVariant } from "@sps/social/relations/profiles-to-file-storage-module-files/sdk/model";
import type { IComponentProps as IDefaultProps } from "../default/interface";

export const variant = profileAvatarVariant;
export interface IComponentProps extends Omit<IDefaultProps, "variant"> {
  variant: typeof variant;
}
