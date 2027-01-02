import type { AccountLink } from "../../../../../social/profile";
import type { RbacAccountUser } from "../../../../shared";

export const variant = "me-account";

export interface ISubjectAccountProps {
  variant?: "me-account";
  profileHref?: string;
  signedIn?: boolean;
  user?: RbacAccountUser;
  workspaceLinks?: (AccountLink & { adminOnly?: boolean })[];
  language?: "en" | "ru";
  onNavigate?: () => void;
}

type IVariantInputs = NonNullable<ISubjectAccountProps>;

export interface IComponentProps extends Omit<IVariantInputs, "variant"> {
  variant?: "me-account";
}

export interface IComponentPropsExtended extends IComponentProps {}
