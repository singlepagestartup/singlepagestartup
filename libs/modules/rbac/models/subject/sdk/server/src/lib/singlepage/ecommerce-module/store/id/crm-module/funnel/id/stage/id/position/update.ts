import {
  storeMoveFunnelStagePath,
  storeMoveFunnelStageSchema,
  type IStoreMoveFunnelStageInput,
  type IStoreMoveFunnelStageResult,
} from "@sps/rbac/models/subject/sdk/model";
import { type IRequest, request } from "../../../../../../../utils";

export interface IProps extends IRequest {
  params?: undefined;
  data: IStoreMoveFunnelStageInput;
}

export type IResult = IStoreMoveFunnelStageResult;

export function action(props: IProps): Promise<IResult> {
  const body = storeMoveFunnelStageSchema
    .omit({ storeId: true, funnelId: true, stageId: true })
    .strip()
    .parse(props.data);
  return request<IResult>(
    storeMoveFunnelStagePath(props.id, props.data),
    props,
    "PATCH",
    body,
  );
}
