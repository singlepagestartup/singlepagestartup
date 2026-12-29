import {
  storeJoinTaskChatPath,
  storeJoinTaskChatSchema,
  type IStoreJoinTaskChatInput,
  type IStoreJoinTaskChatResult,
} from "@sps/rbac/models/subject/sdk/model";
import { type IRequest, request } from "../../../../../../utils";

export interface IProps extends IRequest {
  params?: undefined;
  data: IStoreJoinTaskChatInput;
}

export type IResult = IStoreJoinTaskChatResult;

export function action(props: IProps): Promise<IResult> {
  const body = storeJoinTaskChatSchema
    .omit({ storeId: true, taskId: true })
    .strip()
    .parse(props.data);
  return request<IResult>(
    storeJoinTaskChatPath(props.id, props.data),
    props,
    "POST",
    body,
  );
}
