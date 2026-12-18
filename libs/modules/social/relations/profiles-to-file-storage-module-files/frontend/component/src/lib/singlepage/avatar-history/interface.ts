import { profileAvatarHistoryVariant } from "@sps/social/relations/profiles-to-file-storage-module-files/sdk/model";
import type { IComponentProps as IHiddenProps } from "@sps/shared-frontend-components/singlepage/hidden/interface";

export const variant = profileAvatarHistoryVariant;
export interface IComponentProps extends Omit<IHiddenProps, "variant"> {
  variant: typeof variant;
}
