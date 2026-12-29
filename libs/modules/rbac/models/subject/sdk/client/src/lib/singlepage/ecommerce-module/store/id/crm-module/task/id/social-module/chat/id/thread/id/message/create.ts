"use client";
import {
  api,
  type IProps as IServerProps,
  type IResult as IServerResult,
} from "@sps/rbac/models/subject/sdk/server";
import {
  storeThreadPath,
  clientHost,
  type ICrmWorkspaceConversation,
} from "@sps/rbac/models/subject/sdk/model";
import { saturateHeaders } from "@sps/shared-frontend-client-utils";
import { useMutation } from "@tanstack/react-query";
import {
  queryClient,
  consistencyQueryKey,
} from "@sps/shared-frontend-client-api";

export type IProps = Record<string, never>;
export type IResult =
  IServerResult["IEcommerceModuleStoreFindByIdCrmModuleTaskFindByIdSocialModuleChatFindByIdThreadFindByIdMessageCreateResult"];

export function action(_props: IProps) {
  return useMutation({
    mutationFn: (
      props: IServerProps["IEcommerceModuleStoreFindByIdCrmModuleTaskFindByIdSocialModuleChatFindByIdThreadFindByIdMessageCreateProps"],
    ) =>
      api.ecommerceModuleStoreFindByIdCrmModuleTaskFindByIdSocialModuleChatFindByIdThreadFindByIdMessageCreate(
        {
          ...props,
          host: clientHost,
          options: {
            ...props.options,
            headers: saturateHeaders(props.options?.headers),
          },
        },
      ),
    onSuccess: (message, props) => {
      const queryKey = consistencyQueryKey(
        storeThreadPath(props),
        undefined,
        clientHost,
      );
      queryClient.setQueryData<ICrmWorkspaceConversation>(
        queryKey,
        (current) => {
          if (
            !current ||
            current.messages.some(({ id }) => id === message.id)
          ) {
            return current;
          }
          return { ...current, messages: [...current.messages, message] };
        },
      );
    },
  });
}
