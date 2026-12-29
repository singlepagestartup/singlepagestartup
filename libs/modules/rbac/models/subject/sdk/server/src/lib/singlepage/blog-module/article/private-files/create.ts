import {
  articlePrivateFilesPath,
  type IArticlePrivateFileCreate,
  type IArticlePrivateFiles,
} from "@sps/rbac/models/subject/sdk/model";
import { type IScope, request } from "./utils";
export interface IProps extends IScope {
  data: IArticlePrivateFileCreate;
  file: File;
}
export type IResult = IArticlePrivateFiles;
export function action(props: IProps): Promise<IResult> {
  const body = new FormData();
  body.set("data", JSON.stringify(props.data));
  body.set("file", props.file);
  return request(props, articlePrivateFilesPath(props.articleId), "POST", body);
}
