export const variant = "subject-me-profile-navigation";
export type ProfileLink = {
  path: string;
  href: string;
  label: string;
  icon: "profile" | "sign-in" | "wallets" | "orders" | "privacy";
};
export interface IComponentProps {
  variant?: typeof variant;
  language?: "ru" | "en";
  id?: string;
  activePath: string;
  items?: readonly ProfileLink[];
}
export interface IComponentPropsExtended extends IComponentProps {}
