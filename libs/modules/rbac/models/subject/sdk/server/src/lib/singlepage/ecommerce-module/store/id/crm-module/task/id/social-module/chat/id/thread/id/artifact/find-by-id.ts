import {
  type IStoreTaskThreadScope,
  storeArtifactPath,
} from "@sps/rbac/models/subject/sdk/model";
import {
  type IRequest,
  requestFile,
} from "../../../../../../../../../../utils";

export interface IProps extends IRequest, IStoreTaskThreadScope {
  artifactId: string;
  params?: undefined;
  maxBytes?: number;
}

export type IResult = Blob;

export function action(props: IProps): Promise<IResult> {
  return requestFile(storeArtifactPath(props), props);
}
