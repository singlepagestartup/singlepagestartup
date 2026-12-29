import {
  storeCreateFunnelPath,
  storeCreateFunnelSchema,
  type IStoreCreateFunnelInput,
  type IStoreCreateFunnelResult,
} from "@sps/rbac/models/subject/sdk/model";
import { type IRequest, request } from "../../../utils";

export interface IProps extends IRequest {
  params?: undefined;
  data: IStoreCreateFunnelInput;
}

export type IResult = IStoreCreateFunnelResult;

export function action(props: IProps): Promise<IResult> {
  const body = storeCreateFunnelSchema
    .omit({ storeId: true })
    .strip()
    .parse(props.data);
  return request<IResult>(
    storeCreateFunnelPath(props.id, props.data),
    props,
    "POST",
    body,
  );
}
