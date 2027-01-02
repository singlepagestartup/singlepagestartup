export const variant = "rbac-module-subject-me-settings" as const;
export interface IComponentProps {
  variant?: typeof variant;
  initialSection?: "profile" | "sign-in" | "data";
  state?: "ready" | "loading" | "error";
  isAdmin?: boolean;
  language?: "en" | "ru";
}
export interface IComponentPropsExtended extends IComponentProps {}
