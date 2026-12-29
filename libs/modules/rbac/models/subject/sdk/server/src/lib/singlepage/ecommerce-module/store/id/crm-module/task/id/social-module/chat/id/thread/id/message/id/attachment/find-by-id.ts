import {
  type IStoreTaskThreadMessageScope,
  storeAttachmentPath,
} from "@sps/rbac/models/subject/sdk/model";
import {
  type IRequest,
  requestFile,
} from "../../../../../../../../../../../../utils";

export interface IProps extends IRequest, IStoreTaskThreadMessageScope {
  attachmentId: string;
  params?: undefined;
  maxBytes?: number;
}

export type IResult = Blob;

export function action(props: IProps): Promise<IResult> {
  return requestFile(storeAttachmentPath(props), props);
}
