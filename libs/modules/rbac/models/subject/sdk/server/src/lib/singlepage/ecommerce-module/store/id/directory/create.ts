import {
  type IStoreDirectoryScope,
  storeDirectoryPath,
  type IStoreCatalogDirectoryItem,
  type IStoreCatalogDirectoryCreate,
} from "@sps/rbac/models/subject/sdk/model";
import { type IRequest, request } from "../../utils";
export interface IProps extends IRequest, IStoreDirectoryScope {
  data: IStoreCatalogDirectoryCreate;
}
export type IResult = IStoreCatalogDirectoryItem;
export function action(props: IProps): Promise<IResult> {
  return request<IResult>(storeDirectoryPath(props), props, "POST", props.data);
}
