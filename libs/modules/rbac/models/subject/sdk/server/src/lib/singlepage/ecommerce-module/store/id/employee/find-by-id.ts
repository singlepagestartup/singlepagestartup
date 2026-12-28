import {
  type IStoreEmployeeScope,
  storeEmployeePath,
  type IStoreEmployeeProfile,
} from "@sps/rbac/models/subject/sdk/model";
import { type IRequest, request } from "../../utils";

export interface IProps extends IRequest, IStoreEmployeeScope {
  params?: undefined;
}

export type IResult = IStoreEmployeeProfile;

export function action(props: IProps): Promise<IResult> {
  return request<IResult>(storeEmployeePath(props), props, "GET");
}
