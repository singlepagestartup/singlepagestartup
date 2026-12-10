import { route, serverHost } from "@sps/rbac/models/subject/sdk/model";
import {
  responsePipe,
  transformResponseItem,
  type NextRequestOptions,
} from "@sps/shared-utils";

export interface IProps {
  id: string;
  socialModuleProfileId: string;
  socialModuleChatId: string;
  socialModuleThreadId: string;
  host?: string;
  options?: Partial<NextRequestOptions>;
}
export type IResult = Record<string, boolean>;

export async function action(props: IProps): Promise<IResult> {
  const {
    id,
    socialModuleProfileId,
    socialModuleChatId,
    socialModuleThreadId,
    host = serverHost,
  } = props;
  const path = `${route}/${id}/social-module/profiles/${socialModuleProfileId}/chats/${socialModuleChatId}/threads/${socialModuleThreadId}/presence`;
  const res = await fetch(host + path, {
    ...props.options,
    credentials: "include",
    cache: "no-store",
  });
  return transformResponseItem<IResult>(
    await responsePipe<{ data: IResult }>({ res }),
  );
}
