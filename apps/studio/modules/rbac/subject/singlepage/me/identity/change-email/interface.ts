import type { RbacIdentity } from "../../../../../shared";

export const variant = "me-identity-change-email";

export interface IIdentityChangeProps {
  variant?: "me-identity-change-email";
  subjectId?: string;
  identity: RbacIdentity;
  mode?: "change" | "verify";
  onUpdate?: (identity: RbacIdentity) => void;
  onVerified?: (identity: RbacIdentity) => void;
}

type IVariantInputs = NonNullable<IIdentityChangeProps>;

export interface IComponentProps extends Omit<IVariantInputs, "variant"> {
  variant?: "me-identity-change-email";
}

export interface IComponentPropsExtended extends IComponentProps {}
