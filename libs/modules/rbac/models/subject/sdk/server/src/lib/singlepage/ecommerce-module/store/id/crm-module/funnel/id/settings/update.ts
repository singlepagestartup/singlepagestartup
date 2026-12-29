import {
  storeSaveFunnelSettingsPath,
  storeSaveFunnelSettingsSchema,
  type IStoreSaveFunnelSettingsInput,
  type IStoreSaveFunnelSettingsResult,
} from "@sps/rbac/models/subject/sdk/model";
import { type IRequest, request } from "../../../../../utils";

export interface IProps extends IRequest {
  params?: undefined;
  data: IStoreSaveFunnelSettingsInput;
}

export type IResult = IStoreSaveFunnelSettingsResult;

export function action(props: IProps): Promise<IResult> {
  const body = storeSaveFunnelSettingsSchema
    .omit({ storeId: true, funnelId: true })
    .strip()
    .parse(props.data);
  return request<IResult>(
    storeSaveFunnelSettingsPath(props.id, props.data),
    props,
    "PATCH",
    body,
  );
}
