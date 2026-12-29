import {
  storeAskOfferPath,
  storeAskOfferSchema,
  type IStoreAskOfferInput,
  type IStoreAskOfferResult,
} from "@sps/rbac/models/subject/sdk/model";
import { type IRequest, request } from "../../../../utils";

export interface IProps extends IRequest {
  params?: undefined;
  data: IStoreAskOfferInput;
}

export type IResult = IStoreAskOfferResult;

export function action(props: IProps): Promise<IResult> {
  const body = storeAskOfferSchema
    .omit({ storeId: true, offerId: true })
    .strip()
    .parse(props.data);
  return request<IResult>(
    storeAskOfferPath(props.id, props.data),
    props,
    "POST",
    body,
  );
}
