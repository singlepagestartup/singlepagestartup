import { Component as BlogModuleArticle } from "../../../../blog/article";
import type { IComponentProps } from "./interface";
export function Component(props: IComponentProps) {
  return <BlogModuleArticle {...props} variant="publication-editor" />;
}
