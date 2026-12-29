import {
  type IStoreScope,
  storeOptionsPath,
  type IStoreTaskOptions,
} from "@sps/rbac/models/subject/sdk/model";
import { type IRequest, request } from "../../utils";

export interface IProps extends IRequest, IStoreScope {
  params?: { view?: "editor" };
}

export type IResult = IStoreTaskOptions;

export function action(props: IProps): Promise<IResult> {
  return request<IResult>(storeOptionsPath(props), props, "GET");
}
