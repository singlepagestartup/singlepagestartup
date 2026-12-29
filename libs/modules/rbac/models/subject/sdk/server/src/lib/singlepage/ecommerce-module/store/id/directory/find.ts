import {
  type IStoreDirectoryScope,
  storeDirectoryPath,
  type IStoreCatalogDirectoryPage,
} from "@sps/rbac/models/subject/sdk/model";
import { type IRequest, request } from "../../utils";
export interface IProps extends IRequest, IStoreDirectoryScope {
  params: { offset: number; limit?: number; search?: string };
}
export type IResult = IStoreCatalogDirectoryPage;
export function action(props: IProps): Promise<IResult> {
  return request<IResult>(storeDirectoryPath(props), props, "GET");
}
