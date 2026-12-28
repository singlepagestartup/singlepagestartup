"use client";
import "client-only";

import { Component as ChildComponent } from "./Component";
import { api } from "@sps/rbac/models/subject/sdk/client";
import { IComponentProps } from "./interface";

export default function Component(props: IComponentProps) {
  const chat = api.socialModuleProfileFindByIdChatFindById({
    id: props.data.id,
    socialModuleProfileId: props.socialModuleProfile.id,
    socialModuleChatId: props.socialModuleChatId,
  });
  if (
    chat.isError ||
    chat.data?.variant === "order-support" ||
    (chat.data?.chatMembership?.variant !== "owner" &&
      chat.data?.storeMembership?.variant !== "owner")
  )
    return null;
  return <ChildComponent {...props} />;
}
