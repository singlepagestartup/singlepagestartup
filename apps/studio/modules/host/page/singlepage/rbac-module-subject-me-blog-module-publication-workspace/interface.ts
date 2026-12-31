export const variant =
  "rbac-module-subject-me-blog-module-publication-workspace" as const;
export interface IComponentProps {
  variant?: typeof variant;
  empty?: boolean;
  longValues?: boolean;
  create?: boolean;
  screen?: "list" | "profile" | "new" | "edit" | "products";
  articleId?: string;
  access?: "guest" | "no-profile" | "denied";
  saveError?: boolean;
  state?: "ready" | "loading" | "error";
  language?: "en" | "ru";
}
export interface IComponentPropsExtended extends IComponentProps {}
