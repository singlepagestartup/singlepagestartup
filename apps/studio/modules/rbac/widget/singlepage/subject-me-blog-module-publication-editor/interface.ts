import type { IComponentProps as ArticleProps } from "../../../../blog/article";
export type { IPublication } from "../../../../blog/article";
export const variant = "subject-me-blog-module-publication-editor" as const;
export interface IComponentProps extends Omit<
  Extract<ArticleProps, { variant: "publication-editor" }>,
  "variant"
> {
  variant?: typeof variant;
}
export interface IComponentPropsExtended extends IComponentProps {}
