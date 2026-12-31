export const variant = "rbac-module-subject-me-customer-orders" as const;
export interface IComponentProps {
  variant?: typeof variant;
  language?: "en" | "ru";
  empty?: boolean;
  state?: "ready" | "loading" | "error";
  longValues?: boolean;
  view?: "list" | "detail" | "subscription" | "paginated";
}
export interface IComponentPropsExtended extends IComponentProps {}
