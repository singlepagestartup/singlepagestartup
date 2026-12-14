import { ISpsComponentBase } from "@sps/ui-adapter";
import type { ReactNode } from "react";

export interface IArticlePrivateFilesSlot {
  renderArticlePrivateFiles?: (props: {
    articleId: string;
    language: string;
  }) => ReactNode;
}

export interface IComponentProps
  extends ISpsComponentBase, IArticlePrivateFilesSlot {
  url: string;
}
