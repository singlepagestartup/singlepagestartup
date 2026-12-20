"use client";

import {
  api,
  Provider,
} from "@sps/social/relations/chats-to-file-storage-module-files/sdk/client";
import {
  insertSchema,
  route,
  variants,
} from "@sps/social/relations/chats-to-file-storage-module-files/sdk/model";
import { SchemaForm } from "@sps/shared-frontend-components/singlepage/admin-v2/form/schema";
import { Component as SocialChat } from "@sps/social/models/chat/frontend/component/src/lib/startup/admin-v2/select-input/client";
import { Component as FileStorageFile } from "@sps/file-storage/models/file/frontend/component/src/lib/startup/admin-v2/select-input/client";
import type { IComponentProps } from "./interface";

export function Component(props: IComponentProps) {
  return (
    <SchemaForm
      module="social"
      name="chats-to-file-storage-module-files"
      type="relation"
      language={props.language}
      api={api}
      Provider={Provider}
      schema={insertSchema}
      variants={variants}
      data={props.data}
      initialValues={props.data ? { ...props.data } : undefined}
      invalidateOnSave={[route]}
      renderField={({ name, form }) => {
        if (name === "chatId") {
          return (
            <SocialChat
              language={props.language}
              isServer={false}
              variant="admin-v2-select-input"
              formFieldName={name}
              form={form}
            />
          );
        }
        if (name === "fileStorageModuleFileId") {
          return (
            <FileStorageFile
              language={props.language}
              isServer={false}
              variant="admin-v2-select-input"
              formFieldName={name}
              form={form}
            />
          );
        }
        return undefined;
      }}
    />
  );
}
