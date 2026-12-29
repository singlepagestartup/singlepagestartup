import {
  type IStoreDirectoryScope,
  storeDirectoryRecordPath,
  type IStoreCatalogDirectoryDetail,
} from "@sps/rbac/models/subject/sdk/model";
import { type IRequest, request } from "../../utils";
export interface IProps extends IRequest, IStoreDirectoryScope {
  recordId: string;
}
export type IResult = IStoreCatalogDirectoryDetail;
export function action(props: IProps): Promise<IResult> {
  return request<IResult>(storeDirectoryRecordPath(props), props, "GET");
}
