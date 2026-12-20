"use client";

import { Component as FileStorageModuleFile } from "@sps/file-storage/models/file/frontend/component";
import type { IModel as IFileStorageModuleFile } from "@sps/file-storage/models/file/sdk/model";
import { Component as MessagesToFileStorageModuleFiles } from "@sps/social/relations/messages-to-file-storage-module-files/frontend/component";
import type { IModel as IMessagesToFileStorageModuleFiles } from "@sps/social/relations/messages-to-file-storage-module-files/sdk/model";

import { MessageAttachmentList } from "@sps/ui-adapter";
import { getFilePreviewKind } from "@sps/shared-frontend-client-utils";

interface IAttachment {
  file: IFileStorageModuleFile;
  link?: IMessagesToFileStorageModuleFiles;
}

interface IAttachmentListProps {
  items: IAttachment[];
  language: string;
}

function AttachmentList({ items, language }: IAttachmentListProps) {
  if (!items.length) return null;
  return (
    <MessageAttachmentList
      items={items}
      language={language}
      label={language === "ru" ? "Файлы сообщения" : "Message attachments"}
      itemId={({ file, link }) => link?.id ?? file.id}
      isPhoto={({ file }) =>
        getFilePreviewKind({
          name: file.file || file.adminTitle || file.id,
          mimeType: file.mimeType,
          extension: file.extension,
        }) === "image"
      }
    >
      {({ file, link }) => {
        const attachment = (
          <FileStorageModuleFile
            isServer={false}
            variant="attachment-ai-chat"
            layout="message"
            dataSource="props"
            data={file}
            language={language}
          />
        );
        if (!link) return attachment;
        return (
          <div
            data-module="social"
            data-relation="messages-to-file-storage-module-files"
            data-id={link.id}
            data-variant={link.variant}
            className="contents"
          >
            {attachment}
          </div>
        );
      }}
    </MessageAttachmentList>
  );
}

interface IMessageAttachmentsProps {
  files?: IFileStorageModuleFile[];
  language: string;
  messageId: string;
}

export function MessageAttachments(props: IMessageAttachmentsProps) {
  if (props.files) {
    return (
      <AttachmentList
        items={props.files.map((file) => ({ file }))}
        language={props.language}
      />
    );
  }
  return (
    <MessagesToFileStorageModuleFiles
      language={props.language}
      variant="find"
      isServer={false}
      apiProps={{
        params: {
          filters: {
            and: [
              { column: "messageId", method: "eq", value: props.messageId },
            ],
          },
          orderBy: { and: [{ column: "orderIndex", method: "asc" }] },
        },
      }}
    >
      {({ data: links }) => {
        if (!links?.length) return null;
        const ids = links.map((link) => link.fileStorageModuleFileId);
        return (
          <FileStorageModuleFile
            language={props.language}
            isServer={false}
            variant="find"
            apiProps={{
              params: {
                filters: {
                  and: [{ column: "id", method: "inArray", value: ids }],
                },
              },
            }}
          >
            {({ data: files }) => {
              const byId = new Map(files?.map((file) => [file.id, file]));
              return (
                <AttachmentList
                  items={links.flatMap((link) => {
                    const file = byId.get(link.fileStorageModuleFileId);
                    return file ? [{ file, link }] : [];
                  })}
                  language={props.language}
                />
              );
            }}
          </FileStorageModuleFile>
        );
      }}
    </MessagesToFileStorageModuleFiles>
  );
}
