import type { ISpsComponentBase } from "@sps/ui-adapter";
import type { IArticlePrivateWidgetSettings } from "@sps/rbac/models/subject/sdk/model/src/lib/blog-article-private-widgets";

export const variant = "admin-v2-blog-module-article-private-widgets" as const;

export interface IComponentProps extends ISpsComponentBase {
  variant: typeof variant;
  isServer: false;
  blogModuleArticleId: string;
}

export interface IComponentPropsExtended {
  language: string;
  blogModuleArticleId: string;
  data?: IArticlePrivateWidgetSettings;
  loading: boolean;
  reload: () => void;
}
