import {
  storeOpenEmployeeChatPath,
  storeOpenEmployeeChatSchema,
  type IStoreOpenEmployeeChatInput,
  type IStoreOpenEmployeeChatResult,
} from "@sps/rbac/models/subject/sdk/model";
import { type IRequest, request } from "../../../../../utils";

export interface IProps extends IRequest {
  params?: undefined;
  data: IStoreOpenEmployeeChatInput;
}

export type IResult = IStoreOpenEmployeeChatResult;

export function action(props: IProps): Promise<IResult> {
  const body = storeOpenEmployeeChatSchema
    .omit({ storeId: true, subjectId: true })
    .strip()
    .parse(props.data);
  return request<IResult>(
    storeOpenEmployeeChatPath(props.id, props.data),
    props,
    "POST",
    body,
  );
}
