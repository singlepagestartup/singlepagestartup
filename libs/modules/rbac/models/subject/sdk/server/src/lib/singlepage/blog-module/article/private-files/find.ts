import {
  articlePrivateFilesPath,
  type IArticlePrivateFiles,
} from "@sps/rbac/models/subject/sdk/model";
import { type IScope, request } from "./utils";
export interface IProps extends IScope {}
export type IResult = IArticlePrivateFiles;
export function action(props: IProps): Promise<IResult> {
  return request(props, articlePrivateFilesPath(props.articleId), "GET");
}
