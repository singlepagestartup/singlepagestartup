export const variant = "rbac-module-subject-me-settings" as const;
export interface IComponentProps {
  variant?: typeof variant;
  initialSection?: "profile" | "sign-in" | "purchases" | "data";
  state?: "ready" | "loading" | "error";
  language?: "en" | "ru";
}
export interface IComponentPropsExtended extends IComponentProps {}
