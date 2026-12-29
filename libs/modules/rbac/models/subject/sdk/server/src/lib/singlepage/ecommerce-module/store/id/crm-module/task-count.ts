import {
  type IStoreScope,
  storeCrmModuleTaskCountPath,
  type IStoreCrmModuleTaskCount,
} from "@sps/rbac/models/subject/sdk/model";
import { type IRequest, request } from "../../utils";

export interface IProps extends IRequest, IStoreScope {
  params?: undefined;
}

export type IResult = IStoreCrmModuleTaskCount;

export function action(props: IProps): Promise<IResult> {
  return request<IResult>(storeCrmModuleTaskCountPath(props), props, "GET");
}
