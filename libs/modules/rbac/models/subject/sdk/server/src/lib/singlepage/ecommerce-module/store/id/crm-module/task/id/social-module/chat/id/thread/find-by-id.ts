import {
  type IStoreTaskThreadScope,
  storeThreadPath,
  type ICrmWorkspaceConversation,
} from "@sps/rbac/models/subject/sdk/model";
import { type IRequest, request } from "../../../../../../../../utils";

export interface IProps extends IRequest, IStoreTaskThreadScope {
  params?: undefined;
}

export type IResult = ICrmWorkspaceConversation;

export function action(props: IProps): Promise<IResult> {
  return request<IResult>(storeThreadPath(props), props, "GET");
}
