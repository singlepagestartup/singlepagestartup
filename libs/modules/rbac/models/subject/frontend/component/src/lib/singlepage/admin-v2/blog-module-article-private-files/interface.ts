import type { ISpsComponentBase } from "@sps/ui-adapter";
import type { IArticlePrivateFiles } from "@sps/rbac/models/subject/sdk/model/src/lib/blog-module-article-private-files";

export const variant = "admin-v2-blog-module-article-private-files" as const;

export interface IComponentProps extends ISpsComponentBase {
  variant: typeof variant;
  isServer: false;
  blogModuleArticleId: string;
}

export interface IComponentPropsExtended {
  language: string;
  blogModuleArticleId: string;
  data?: IArticlePrivateFiles;
  loading: boolean;
  reload: () => void;
}
