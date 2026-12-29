import {
  articlePrivateFileRolePath,
  type IArticlePrivateFiles,
} from "@sps/rbac/models/subject/sdk/model";
import { type IScope, request } from "../../../utils";
export interface IProps extends IScope {
  fileId: string;
  roleId: string;
}
export type IResult = IArticlePrivateFiles;
export function action(props: IProps): Promise<IResult> {
  return request(props, articlePrivateFileRolePath(props), "DELETE");
}
