"use client";

import { IComponentPropsExtended, variant, IModel } from "./interface";
import {
  variants,
  insertSchema,
} from "@sps/social/relations/profiles-to-chats/sdk/model";
import { api as profilesToChatsApi } from "@sps/social/relations/profiles-to-chats/sdk/client";
import { useForm } from "react-hook-form";
import { FormField } from "@sps/ui-adapter";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { Component as Chat } from "@sps/social/models/chat/frontend/component";
import { Component as Profile } from "@sps/social/models/profile/frontend/component";
import { Component as ParentAdminForm } from "@sps/shared-frontend-components/singlepage/admin-v2/form/Component";
import { useGetAdminFormState } from "@sps/shared-frontend-client-hooks";

export function Component(props: IComponentPropsExtended) {
  const updateEntity = profilesToChatsApi.update();
  const createEntity = profilesToChatsApi.create();

  const { status } = useGetAdminFormState({
    updateEntity,
    createEntity,
  });

  const form = useForm<z.infer<typeof insertSchema>>({
    resolver: zodResolver(insertSchema),
    defaultValues: {
      variant: props.data?.variant || "default",
      chatId: props.data?.chatId || "",
      orderIndex: props.data?.orderIndex || 0,
      profileId: props.data?.profileId || "",
      className: props.data?.className || "",
    },
  });

  async function onSubmit(data: z.infer<typeof insertSchema>) {
    if (props.data?.id) {
      updateEntity.mutate({ id: props.data?.id, data });
      return;
    }

    createEntity.mutate({
      data,
    });
  }

  return (
    <ParentAdminForm<IModel, typeof variant>
      {...props}
      isServer={false}
      module="social"
      form={form}
      id={props.data?.id}
      onSubmit={onSubmit}
      variant={props.variant}
      name="profiles-to-chats"
      type="relation"
      status={status}
    >
      <div className="flex flex-col gap-6">
        <FormField
          ui="shadcn"
          type="number"
          label="Order index"
          name="orderIndex"
          form={form}
          placeholder="Order index"
        />

        <FormField
          ui="shadcn"
          type="text"
          label="Class name"
          name="className"
          form={form}
          placeholder="Class name"
        />

        <FormField
          ui="shadcn"
          type="select"
          label="Variant"
          name="variant"
          form={form}
          placeholder="Select variant"
          options={Array.from(
            new Set<string>([
              ...variants,
              ...(props.data?.variant ? [props.data.variant] : []),
            ]),
            (value) => [value, value],
          )}
        />

        <Profile
          language={props.language}
          isServer={false}
          variant="admin-v2-select-input"
          formFieldName="profileId"
          form={form}
        />

        <Chat
          language={props.language}
          isServer={false}
          variant="admin-v2-select-input"
          formFieldName="chatId"
          form={form}
        />
      </div>
    </ParentAdminForm>
  );
}
