import { ISpsComponentBase } from "@sps/ui-adapter";
import type { ReactNode } from "react";

export interface IArticlePrivateContentSlots {
  renderArticlePrivateFiles?: (props: {
    articleId: string;
    language: string;
  }) => ReactNode;
}

export interface IComponentProps
  extends ISpsComponentBase, IArticlePrivateContentSlots {
  url: string;
}
