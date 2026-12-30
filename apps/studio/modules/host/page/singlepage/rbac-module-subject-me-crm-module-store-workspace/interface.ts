export const variant =
  "rbac-module-subject-me-crm-module-store-workspace" as const;
export interface IComponentProps {
  variant?: typeof variant;
  language?: "en" | "ru";
  empty?: boolean;
  state?: "ready" | "loading" | "error";
  longValues?: boolean;
}
export interface IComponentPropsExtended extends IComponentProps {}
