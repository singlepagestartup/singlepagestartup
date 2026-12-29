import { serverHost, route } from "@sps/rbac/models/subject/sdk/model";
import {
  NextRequestOptions,
  responsePipe,
  consistencyRequestOptions,
  transformResponseItem,
} from "@sps/shared-utils";
import QueryString from "qs";
import { IModel as ISocialModuleChat } from "@sps/social/models/chat/sdk/model";

import type { IModel as ICrmTask } from "@sps/crm/models/task/sdk/model";
import type { IModel as IStoreMembership } from "@sps/rbac/relations/subjects-to-ecommerce-module-stores/sdk/model";
import type {
  IModel as ISocialModuleProfile,
  IProfilePresentation,
} from "@sps/social/models/profile/sdk/model";

export interface IProps {
  id: string;
  socialModuleProfileId: string;
  socialModuleChatId: string;
  host?: string;
  tag?: string;
  revalidate?: number;
  params?: {
    includeParticipants?: boolean;
    [key: string]: any;
  };
  options?: Partial<NextRequestOptions>;
}

export type IResult = ISocialModuleChat & {
  coverFileId?: string | null;
  taskChatStaff?: boolean;
  chatMembership?: { variant: "owner" };
  storeMembership?: { variant: "owner" };
  serviceTask?: Pick<ICrmTask, "status" | "assigneeKind"> & {
    assigneeId?: string;
    storeMembership?: Pick<IStoreMembership, "variant">;
  };
  protectedProfileIds?: string[];
  mainThreadId?: string;
  taskChatThreadId?: string;
  participants?: ISocialModuleProfile[];
  participantPresentations?: IProfilePresentation[];
};

export async function action(props: IProps): Promise<IResult> {
  const {
    id,
    socialModuleProfileId,
    socialModuleChatId,
    params,
    options,
    host = serverHost,
  } = props;

  const stringifiedQuery = QueryString.stringify(params, {
    encodeValuesOnly: true,
  });

  const requestOptions: NextRequestOptions = {
    credentials: "include",
    method: "GET",
    ...options,
    next: {
      ...options?.next,
    },
  };

  const res = await fetch(
    `${host}${route}/${id}/social-module/profiles/${socialModuleProfileId}/chats/${socialModuleChatId}?${stringifiedQuery}`,
    await consistencyRequestOptions(
      `${host}${route}/${id}/social-module/profiles/${socialModuleProfileId}/chats/${socialModuleChatId}?${stringifiedQuery}`,
      requestOptions,
    ),
  );

  const json = await responsePipe<{ data: IResult }>({
    res,
  });

  const transformedData = transformResponseItem<IResult>(json);

  return transformedData;
}
