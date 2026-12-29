import {
  type IStoreDirectoryScope,
  storeDirectoryRecordPath,
  type IStoreCatalogDirectoryDetail,
  type IStoreCatalogDirectoryUpdate,
} from "@sps/rbac/models/subject/sdk/model";
import { type IRequest, request } from "../../../utils";
export interface IProps extends IRequest, IStoreDirectoryScope {
  recordId: string;
  data: IStoreCatalogDirectoryUpdate;
}
export type IResult = IStoreCatalogDirectoryDetail;
export function action(props: IProps): Promise<IResult> {
  return request<IResult>(
    storeDirectoryRecordPath(props),
    props,
    "PATCH",
    props.data,
  );
}
