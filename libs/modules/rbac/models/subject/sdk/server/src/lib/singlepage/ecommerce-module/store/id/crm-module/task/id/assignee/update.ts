import {
  storeAssignPath,
  storeAssignSchema,
  type IStoreAssignInput,
  type IStoreAssignResult,
} from "@sps/rbac/models/subject/sdk/model";
import { type IRequest, request } from "../../../../../utils";

export interface IProps extends IRequest {
  params?: undefined;
  data: IStoreAssignInput;
}

export type IResult = IStoreAssignResult;

export function action(props: IProps): Promise<IResult> {
  const body = storeAssignSchema
    .omit({ storeId: true, taskId: true })
    .strip()
    .parse(props.data);
  return request<IResult>(
    storeAssignPath(props.id, props.data),
    props,
    "PATCH",
    body,
  );
}
