import {
  type IStoreScope,
  storeIntakePath,
  type IStoreTaskOffer,
} from "@sps/rbac/models/subject/sdk/model";
import { type IRequest, request } from "../../../utils";

export interface IProps extends IRequest, IStoreScope {
  params?: undefined;
}

export type IResult = IStoreTaskOffer[];

export function action(props: IProps): Promise<IResult> {
  return request<IResult>(storeIntakePath(props), props, "GET");
}
