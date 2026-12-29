import {
  storeUpdateFunnelStagePath,
  storeUpdateFunnelStageSchema,
  type IStoreUpdateFunnelStageInput,
  type IStoreUpdateFunnelStageResult,
} from "@sps/rbac/models/subject/sdk/model";
import { type IRequest, request } from "../../../../../../utils";

export interface IProps extends IRequest {
  params?: undefined;
  data: IStoreUpdateFunnelStageInput;
}

export type IResult = IStoreUpdateFunnelStageResult;

export function action(props: IProps): Promise<IResult> {
  const body = storeUpdateFunnelStageSchema
    .omit({ storeId: true, funnelId: true })
    .strip()
    .parse(props.data);
  return request<IResult>(
    storeUpdateFunnelStagePath(props.id, props.data),
    props,
    "PATCH",
    body,
  );
}
