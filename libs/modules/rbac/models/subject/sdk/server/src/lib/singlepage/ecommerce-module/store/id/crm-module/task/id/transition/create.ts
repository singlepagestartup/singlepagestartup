import {
  storeTransitionPath,
  storeTransitionSchema,
  type IStoreTransitionInput,
  type IStoreTransitionResult,
} from "@sps/rbac/models/subject/sdk/model";
import { type IRequest, request } from "../../../../../utils";

export interface IProps extends IRequest {
  params?: undefined;
  data: IStoreTransitionInput;
}

export type IResult = IStoreTransitionResult;

export function action(props: IProps): Promise<IResult> {
  const body = storeTransitionSchema
    .omit({ storeId: true, taskId: true })
    .strip()
    .parse(props.data);
  return request<IResult>(
    storeTransitionPath(props.id, props.data),
    props,
    "POST",
    body,
  );
}
