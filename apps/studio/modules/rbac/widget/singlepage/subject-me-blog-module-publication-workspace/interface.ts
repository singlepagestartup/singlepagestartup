export const variant = "subject-me-blog-module-publication-workspace" as const;
export interface IComponentProps {
  variant?: typeof variant;
  empty?: boolean;
  articleId?: string;
  state?: "ready" | "loading" | "error";
  accessState?: "guest" | "no-profile" | "denied";
  signInHref?: string;
  settingsHref?: string;
  saveError?: boolean;
  create?: boolean;
  language?: "en" | "ru";
}
export interface IComponentPropsExtended extends IComponentProps {}
