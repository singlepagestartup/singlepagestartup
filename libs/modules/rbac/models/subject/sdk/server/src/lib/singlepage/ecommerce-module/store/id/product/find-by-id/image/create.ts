import {
  type IStoreProductScope,
  storeProductPath,
  type IStoreProductDetail,
} from "@sps/rbac/models/subject/sdk/model";
import { type IRequest, request } from "../../../../utils";
export interface IProps extends IRequest, IStoreProductScope {
  file: File;
}
export type IResult = IStoreProductDetail;
export function action(props: IProps): Promise<IResult> {
  const form = new FormData();
  form.set("file", props.file);
  return request<IResult>(
    storeProductPath(props) + "/images",
    props,
    "POST",
    form,
  );
}
