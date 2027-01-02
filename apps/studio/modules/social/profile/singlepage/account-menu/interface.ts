export interface IAccountProfile {
  id: string;
  title: string;
  avatar?: string;
}

export const variant = "account-menu";

export interface AccountLink {
  href: string;
  label: string;
  icon: "house" | "newspaper" | "package" | "chat-circle" | "user-circle";
}

export interface IAccountMenuProps {
  variant?: "account-menu";
  data?: IAccountProfile;
  email?: string;
  profileHref?: string;
  onOpenProfile?: () => void;
  workspaceLinks?: AccountLink[];
  language?: "en" | "ru";
  onNavigate?: () => void;
  onSignOut?: () => void;
}

type IVariantInputs = NonNullable<IAccountMenuProps>;

export interface IComponentProps extends Omit<IVariantInputs, "variant"> {
  variant?: "account-menu";
}

export interface IComponentPropsExtended extends IComponentProps {}
