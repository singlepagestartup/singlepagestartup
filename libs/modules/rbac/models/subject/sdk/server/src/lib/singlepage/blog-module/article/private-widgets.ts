import {
  blogArticlePrivateWidgetsPath,
  blogArticlePrivateWidgetSettingsPath,
  type IArticlePrivateWidgetChange,
  type IArticlePrivateWidgetSettings,
  type IArticlePrivateWidgets,
} from "@sps/rbac/models/subject/sdk/model";
import {
  privateRequest as request,
  type IRequest,
} from "../../private-request";

export interface IProps extends IRequest {
  articleId: string;
}

export interface IChangeProps extends IProps {
  data: IArticlePrivateWidgetChange;
}

export function blogArticlePrivateWidgets(props: IProps) {
  return request<IArticlePrivateWidgets>(
    blogArticlePrivateWidgetsPath(props.articleId),
    props,
  );
}

export function blogArticlePrivateWidgetSettings(props: IProps) {
  return request<IArticlePrivateWidgetSettings>(
    blogArticlePrivateWidgetSettingsPath(props.articleId),
    props,
  );
}

export function changeBlogArticlePrivateWidgets(props: IChangeProps) {
  return request<IArticlePrivateWidgetSettings>(
    blogArticlePrivateWidgetSettingsPath(props.articleId),
    props,
    "POST",
    props.data,
  );
}
