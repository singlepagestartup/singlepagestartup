import type { api as blogModuleCategoryApi } from "@sps/blog/models/category/sdk/client";
import type { ISpsComponentBase } from "@sps/ui-adapter";
import type { IModel } from "@sps/rbac/models/subject/sdk/model";
import type { IComponentProps as IAuthenticationProps } from "../../../../authentication/me-default/interface";

export const variant = "me-blog-module-article-create-default" as const;
export interface IComponentProps extends ISpsComponentBase {
  variant: typeof variant;
  apiProps?: IAuthenticationProps["apiProps"];
}
export interface IComponentPropsExtended extends IComponentProps {
  data?: IModel;
  authenticated: boolean;
}
export interface IArticleDraft {
  title: string;
  summary: string;
  body: string;
  categoryId: string;
}

export interface IAuthenticatedEditorProps extends IComponentPropsExtended {
  data: NonNullable<IComponentPropsExtended["data"]>;
}

export interface IEditorProps extends IAuthenticatedEditorProps {
  categories: Pick<
    ReturnType<typeof blogModuleCategoryApi.find>,
    "data" | "isError"
  >;
}
