import {
  storeOpenOrderWorkPath,
  storeOpenOrderWorkSchema,
  type IStoreOpenOrderWorkInput,
  type IStoreOpenOrderWorkResult,
} from "@sps/rbac/models/subject/sdk/model";
import { type IRequest, request } from "../../../../utils";

export interface IProps extends IRequest {
  params?: undefined;
  data: IStoreOpenOrderWorkInput;
}

export type IResult = IStoreOpenOrderWorkResult;

export function action(props: IProps): Promise<IResult> {
  const body = storeOpenOrderWorkSchema
    .omit({ storeId: true, orderId: true })
    .strip()
    .parse(props.data);
  return request<IResult>(
    storeOpenOrderWorkPath(props.id, props.data),
    props,
    "POST",
    body,
  );
}
