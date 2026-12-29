import {
  storeAddOfferPath,
  storeAddOfferSchema,
  type IStoreAddOfferInput,
  type IStoreAddOfferResult,
} from "@sps/rbac/models/subject/sdk/model";
import { type IRequest, request } from "../../../../utils";

export interface IProps extends IRequest {
  params?: undefined;
  data: IStoreAddOfferInput;
}

export type IResult = IStoreAddOfferResult;

export function action(props: IProps): Promise<IResult> {
  const body = storeAddOfferSchema
    .omit({ storeId: true, offerId: true })
    .strip()
    .parse(props.data);
  return request<IResult>(
    storeAddOfferPath(props.id, props.data),
    props,
    "POST",
    body,
  );
}
