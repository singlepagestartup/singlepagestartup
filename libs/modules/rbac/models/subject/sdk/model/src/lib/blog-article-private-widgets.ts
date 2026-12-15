import type { IModel as IBlogWidgetPlacement } from "@sps/blog/relations/articles-to-website-builder-module-widgets/sdk/model";
import type { IModel as IWebsiteBuilderWidget } from "@sps/website-builder/models/widget/sdk/model";
import { route } from "./index";

export const articleAccessTopics = [
  "blog.articles",
  "blog.articles-to-ecommerce-module-products",
  "blog.articles-to-file-storage-module-files",
  "blog.articles-to-website-builder-module-widgets",
  "website-builder.widgets",
  "rbac.subjects-to-roles",
  "rbac.roles-to-permissions",
  "rbac.permissions",
  "rbac.roles",
  "rbac.roles-to-ecommerce-module-products",
  "rbac.subjects-to-ecommerce-module-products",
  "rbac.subjects-to-file-storage-module-files",
  "rbac.subjects-to-blog-module-articles",
  "rbac.subjects-to-social-module-profiles",
  "social.profiles-to-blog-module-articles",
  "social.profiles-to-ecommerce-module-products",
];

export interface IArticlePrivateWidgetPlacement {
  placement: IBlogWidgetPlacement;
  widget: IWebsiteBuilderWidget;
}

export interface IArticlePrivateWidgets {
  widgets: IArticlePrivateWidgetPlacement[];
  locked: boolean;
}

export interface IArticlePrivateWidgetSettings {
  widgets: IArticlePrivateWidgetPlacement[];
  roles: Array<{ id: string; title: string }>;
}

interface IArticlePrivateWidgetContent {
  orderIndex: number;
  title: Record<string, string>;
  description: Record<string, string>;
}

export type IArticlePrivateWidgetChange =
  | ({ action: "create"; roleId: string } & IArticlePrivateWidgetContent)
  | ({ action: "update"; placementId: string } & IArticlePrivateWidgetContent)
  | { action: "grant" | "revoke"; roleId: string };

export function blogArticlePrivateWidgetsPath(articleId: string) {
  return `${route}/me/blog-module/articles/${encodeURIComponent(articleId)}/private-widgets`;
}

export function blogArticlePrivateWidgetSettingsPath(articleId: string) {
  return `${route}/blog-module/articles/${encodeURIComponent(articleId)}/private-widgets`;
}
