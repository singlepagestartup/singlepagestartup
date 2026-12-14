import { ISpsComponentBase } from "@sps/ui-adapter";
import type { ReactNode } from "react";

export interface IArticlePrivateContentSlots {
  renderArticlePrivateWidgets?: (props: {
    articleId: string;
    language: string;
  }) => ReactNode;
  renderArticlePrivateFiles?: (props: {
    articleId: string;
    language: string;
  }) => ReactNode;
}

export interface IComponentProps
  extends ISpsComponentBase, IArticlePrivateContentSlots {
  url: string;
}
