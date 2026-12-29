import {
  type IStoreTaskThreadScope,
  storeSendPath,
  type ICrmWorkspaceThreadMessage,
} from "@sps/rbac/models/subject/sdk/model";
import type { IChatMessage } from "@sps/social/models/message/sdk/model";
import { type IRequest, request } from "../../../../../../../../../../utils";

export interface IProps extends IRequest, IStoreTaskThreadScope {
  params?: undefined;
  data: ICrmWorkspaceThreadMessage;
}

export type IResult = IChatMessage;

export function action(props: IProps): Promise<IResult> {
  const form = new FormData();
  form.append("text", props.data.text);
  form.append("operationKey", props.data.operationKey);
  for (const file of props.data.files ?? []) {
    form.append("files", file);
  }

  return request<IResult>(storeSendPath(props), props, "POST", form);
}
