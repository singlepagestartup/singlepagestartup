import {
  type IStoreTaskScope,
  storeDetailPath,
  type ICrmWorkspaceTaskDetail,
  type ICrmWorkspaceTaskDetailQuery,
} from "@sps/rbac/models/subject/sdk/model";
import { type IRequest, request } from "../../../utils";

export interface IProps extends IRequest, IStoreTaskScope {
  params?: Omit<ICrmWorkspaceTaskDetailQuery, "storeId" | "taskId">;
}

export type IResult = ICrmWorkspaceTaskDetail;

export function action(props: IProps): Promise<IResult> {
  return request<IResult>(storeDetailPath(props), props, "GET");
}
