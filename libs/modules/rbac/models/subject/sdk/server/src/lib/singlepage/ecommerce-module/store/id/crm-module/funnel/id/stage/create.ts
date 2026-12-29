import {
  storeCreateFunnelStagePath,
  storeCreateFunnelStageSchema,
  type IStoreCreateFunnelStageInput,
  type IStoreCreateFunnelStageResult,
} from "@sps/rbac/models/subject/sdk/model";
import { type IRequest, request } from "../../../../../utils";

export interface IProps extends IRequest {
  params?: undefined;
  data: IStoreCreateFunnelStageInput;
}

export type IResult = IStoreCreateFunnelStageResult;

export function action(props: IProps): Promise<IResult> {
  const body = storeCreateFunnelStageSchema
    .omit({ storeId: true, funnelId: true })
    .strip()
    .parse(props.data);
  return request<IResult>(
    storeCreateFunnelStagePath(props.id, props.data),
    props,
    "POST",
    body,
  );
}
