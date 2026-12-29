import {
  type IStoreProductScope,
  storeProductPath,
  type ICatalogCreateOfferResult,
  type IStoreExistingProductOfferCreate,
} from "@sps/rbac/models/subject/sdk/model";
import { type IRequest, request } from "../../../../utils";
export interface IProps extends IRequest, IStoreProductScope {
  data: IStoreExistingProductOfferCreate;
}
export type IResult = ICatalogCreateOfferResult;
export function action(props: IProps): Promise<IResult> {
  return request<IResult>(
    storeProductPath(props) + "/offers",
    props,
    "POST",
    props.data,
  );
}
