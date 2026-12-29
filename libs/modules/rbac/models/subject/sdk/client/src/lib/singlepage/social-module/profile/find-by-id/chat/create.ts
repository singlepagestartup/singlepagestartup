"use client";

import { route, clientHost } from "@sps/rbac/models/subject/sdk/model";
import {
  DefaultError,
  useMutation,
  UseMutationOptions,
} from "@tanstack/react-query";
import { toast } from "sonner";
import { globalActionsStore } from "@sps/shared-frontend-client-store";
import { createId } from "@paralleldrive/cuid2";
import {
  api,
  type IProps as IParentProps,
  type IResult as IParentResult,
} from "@sps/rbac/models/subject/sdk/server";
import { queryClient } from "@sps/shared-frontend-client-api";
import { saturateHeaders } from "@sps/shared-frontend-client-utils";

type ICreateProps = IParentProps["ISocialModuleProfileFindByIdChatCreateProps"];
export type IProps = {
  reactQueryOptions?: Partial<
    UseMutationOptions<IResult, DefaultError, ICreateProps>
  >;
  mute?: boolean;
  id: string;
  socialModuleProfileId: string;
};

export type IResult =
  IParentResult["ISocialModuleProfileFindByIdChatCreateResult"];

export function action(props: IProps) {
  const chatsRoute = `${route}/${props.id}/social-module/profiles/${props.socialModuleProfileId}/chats`;
  const { onSuccess, ...options } = props.reactQueryOptions ?? {};
  return useMutation<IResult, DefaultError, ICreateProps>({
    ...options,
    mutationKey: [chatsRoute],
    mutationFn: async (input) => {
      try {
        return await api.socialModuleProfileFindByIdChatCreate({
          ...input,
          id: props.id,
          socialModuleProfileId: props.socialModuleProfileId,
          options: {
            ...input.options,
            headers: saturateHeaders(input.options?.headers),
          },
          host: clientHost,
        });
      } catch (error) {
        if (!props.mute && error instanceof Error) toast.error(error.message);
        throw error;
      }
    },
    async onSuccess(data, variables, result, context) {
      globalActionsStore.getState().addAction({
        type: "mutation",
        name: chatsRoute,
        props: this,
        result: data,
        timestamp: Date.now(),
        requestId: createId(),
      });
      await queryClient.invalidateQueries({ queryKey: [chatsRoute] });
      return onSuccess?.(data, variables, result, context);
    },
  });
}
