import { serverHost, route } from "@sps/rbac/models/subject/sdk/model";
import {
  NextRequestOptions,
  prepareFormDataToSend,
  responsePipe,
  transformResponseItem,
} from "@sps/shared-utils";
import { IModel as IFileStorageModuleFile } from "@sps/file-storage/models/file/sdk/model";
import { IModel as ISocialModuleProfilesToFileStorageModuleFile } from "@sps/social/relations/profiles-to-file-storage-module-files/sdk/model";

export type TAvatarUpdateData = (
  { file: File; reset?: false } | { reset: true; file?: never }
) & {
  requestId?: string;
  expectedVersion?: string;
};

const requestIds = new WeakMap<TAvatarUpdateData, string>();

export function withAvatarRequestId(data: TAvatarUpdateData) {
  let requestId = data.requestId ?? requestIds.get(data);
  if (!requestId) {
    requestId = crypto.randomUUID();
    requestIds.set(data, requestId);
  }
  return { ...data, requestId };
}

export interface IProps {
  id: string;
  socialModuleProfileId: string;
  host?: string;
  tag?: string;
  revalidate?: number;
  options?: Partial<NextRequestOptions>;
  data: TAvatarUpdateData;
}

export type IResult = {
  file: IFileStorageModuleFile | null;
  relation: ISocialModuleProfilesToFileStorageModuleFile | null;
  version: string;
};

export async function action(props: IProps): Promise<IResult> {
  const { id, socialModuleProfileId, options, host = serverHost, data } = props;

  const formData = prepareFormDataToSend({ data: withAvatarRequestId(data) });

  const requestOptions: NextRequestOptions = {
    credentials: "include",
    method: "POST",
    body: formData,
    ...options,
    next: {
      ...options?.next,
    },
  };

  const res = await fetch(
    `${host}${route}/${id}/social-module/profiles/${socialModuleProfileId}/avatar`,
    requestOptions,
  );
  const json = await responsePipe<{ data: IResult }>({
    res,
  });

  return transformResponseItem<IResult>(json);
}
