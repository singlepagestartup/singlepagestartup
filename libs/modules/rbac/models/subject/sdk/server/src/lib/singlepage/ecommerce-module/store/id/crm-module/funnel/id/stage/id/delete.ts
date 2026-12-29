import {
  storeDeleteFunnelStagePath,
  storeDeleteFunnelStageSchema,
  type IStoreDeleteFunnelStageInput,
  type IStoreDeleteFunnelStageResult,
} from "@sps/rbac/models/subject/sdk/model";
import { type IRequest, request } from "../../../../../../utils";

export interface IProps extends IRequest {
  params?: undefined;
  data: IStoreDeleteFunnelStageInput;
}

export type IResult = IStoreDeleteFunnelStageResult;

export function action(props: IProps): Promise<IResult> {
  const params = storeDeleteFunnelStageSchema
    .omit({ storeId: true, funnelId: true, stageId: true })
    .strip()
    .parse(props.data);
  return request<IResult>(
    storeDeleteFunnelStagePath(props.id, props.data),
    { ...props, params },
    "DELETE",
  );
}
