import type { RbacAccountUser } from "../../../../shared";

export const variant = "me-account";

export interface ISubjectAccountProps {
  variant?: "me-account";
  authorPublished?: boolean;
  signedIn?: boolean;
  user?: RbacAccountUser;
  workspaceLinks?: { href: string; label: string }[];
  language?: "en" | "ru";
  onNavigate?: () => void;
}

type IVariantInputs = NonNullable<ISubjectAccountProps>;

export interface IComponentProps extends Omit<IVariantInputs, "variant"> {
  variant?: "me-account";
}

export interface IComponentPropsExtended extends IComponentProps {}
