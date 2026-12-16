export const variant = "subject-me-blog-module-publication-workspace" as const;
export interface IComponentProps {
  variant?: typeof variant;
  empty?: boolean;
}
export interface IComponentPropsExtended extends IComponentProps {}
