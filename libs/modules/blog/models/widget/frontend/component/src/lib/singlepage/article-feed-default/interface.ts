export type { IModel } from "@sps/blog/models/widget/sdk/model";
import type { IModel } from "@sps/blog/models/widget/sdk/model";
import type { IModel as IWidgetsToWebsiteBuilderModuleWidgets } from "@sps/blog/relations/widgets-to-website-builder-module-widgets/sdk/model";
import type { ReactNode } from "react";
import type {
  IComponentProps as IParent,
  IComponentPropsExtended as IParentExtended,
} from "@sps/shared-frontend-components/singlepage/default/interface";
import type { IModel as IArticle } from "@sps/blog/models/article/sdk/model";
import type { TRenderAuthor } from "@sps/blog/models/article/frontend/component";
export const variant = "article-feed-default" as const;
export interface IComponentProps extends IParent<IModel, typeof variant> {
  renderAuthor?: TRenderAuthor;
}
export interface IComponentPropsExtended extends IParentExtended<
  IModel,
  typeof variant,
  IComponentProps
> {}
export interface IClientReaderProps extends Pick<
  IComponentPropsExtended,
  "data" | "language" | "variant" | "className" | "renderAuthor"
> {}
export interface IViewProps extends Pick<
  IComponentPropsExtended,
  "data" | "language" | "variant" | "className" | "isServer"
> {
  widgetsToWebsiteBuilderModuleWidgets:
    IWidgetsToWebsiteBuilderModuleWidgets[] | undefined;
  children: ReactNode;
  footer?: ReactNode;
}

export interface IClientComponentProps extends IClientReaderProps {
  widgetsToWebsiteBuilderModuleWidgets: IViewProps["widgetsToWebsiteBuilderModuleWidgets"];
  entries: IArticle[];
  page: number;
  pages: number;
  total: number;
  fetching: boolean;
  failed: boolean;
  onPrevious: () => void;
  onNext: () => void;
  onRetry: () => void;
}
