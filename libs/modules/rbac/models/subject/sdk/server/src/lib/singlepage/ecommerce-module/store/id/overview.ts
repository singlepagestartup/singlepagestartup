import {
  type IStoreScope,
  storeOverviewPath,
  type IStoreOverview,
} from "@sps/rbac/models/subject/sdk/model";
import { type IRequest, request } from "../utils";

export interface IProps extends IRequest, IStoreScope {
  params?: undefined;
}

export type IResult = IStoreOverview;

export function action(props: IProps): Promise<IResult> {
  return request<IResult>(storeOverviewPath(props), props, "GET");
}
