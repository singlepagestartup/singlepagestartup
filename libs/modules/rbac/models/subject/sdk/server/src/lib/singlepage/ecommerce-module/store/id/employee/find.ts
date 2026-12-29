import {
  type IStoreScope,
  storeEmployeesPath,
  type IStoreEmployeePage,
  type IStoreEmployeeListQuery,
} from "@sps/rbac/models/subject/sdk/model";
import { type IRequest, request } from "../../utils";

export interface IProps extends IRequest, IStoreScope {
  params?: Omit<IStoreEmployeeListQuery, "storeId">;
}

export type IResult = IStoreEmployeePage;

export function action(props: IProps): Promise<IResult> {
  return request<IResult>(storeEmployeesPath(props), props, "GET");
}
