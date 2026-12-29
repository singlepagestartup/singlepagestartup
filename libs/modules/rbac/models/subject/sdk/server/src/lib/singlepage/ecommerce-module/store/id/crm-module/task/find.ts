import {
  type IStoreScope,
  storeTasksPath,
  type ICrmWorkspaceTask,
  type ICrmWorkspaceTaskQuery,
} from "@sps/rbac/models/subject/sdk/model";
import type { IPage } from "@sps/crm/models/funnel/sdk/model";
import { type IRequest, request } from "../../../utils";

export interface IProps extends IRequest, IStoreScope {
  params?: Omit<ICrmWorkspaceTaskQuery, "storeId">;
}

export type IResult = IPage<ICrmWorkspaceTask>;

export function action(props: IProps): Promise<IResult> {
  return request<IResult>(storeTasksPath(props), props, "GET");
}
