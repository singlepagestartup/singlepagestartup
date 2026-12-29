import {
  storeFulfillPath,
  storeFulfillSchema,
  type IStoreFulfillInput,
  type IStoreFulfillResult,
} from "@sps/rbac/models/subject/sdk/model";
import { type IRequest, request } from "../../../../../../../utils";

export interface IProps extends IRequest {
  params?: undefined;
  data: IStoreFulfillInput;
}

export type IResult = IStoreFulfillResult;

export function action(props: IProps): Promise<IResult> {
  const body = storeFulfillSchema
    .omit({ storeId: true, orderId: true, taskId: true })
    .strip()
    .parse(props.data);
  return request<IResult>(
    storeFulfillPath(props.id, props.data),
    props,
    "POST",
    body,
  );
}
