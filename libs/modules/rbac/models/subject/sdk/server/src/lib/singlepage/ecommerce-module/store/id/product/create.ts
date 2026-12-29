import {
  type IStoreScope,
  storeProductsPath,
  type ICatalogCreateOfferResult,
  type IStoreProductCreate,
} from "@sps/rbac/models/subject/sdk/model";
import { type IRequest, request } from "../../utils";
export interface IProps extends IRequest, IStoreScope {
  data: IStoreProductCreate;
  images?: File[];
}
export type IResult = ICatalogCreateOfferResult;
export function action(props: IProps): Promise<IResult> {
  if (props.images?.length) {
    const form = new FormData();
    form.set("data", JSON.stringify(props.data));
    for (const image of props.images) form.append("images", image);
    return request<IResult>(storeProductsPath(props), props, "POST", form);
  }
  return request<IResult>(storeProductsPath(props), props, "POST", props.data);
}
