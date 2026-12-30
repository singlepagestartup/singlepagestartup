export const variant = "subject-me-blog-module-publication-workspace" as const;
export interface IComponentProps {
  variant?: typeof variant;
  empty?: boolean;
  longValues?: boolean;
  create?: boolean;
  language?: "en" | "ru";
}
export interface IComponentPropsExtended extends IComponentProps {}
