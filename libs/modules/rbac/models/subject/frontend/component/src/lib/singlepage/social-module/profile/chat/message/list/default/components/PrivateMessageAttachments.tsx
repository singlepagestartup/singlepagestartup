"use client";

import { memo, useCallback, useMemo } from "react";
import { getFilePreviewKind } from "@sps/shared-frontend-client-utils";
import { FilePreview, MessageAttachmentList } from "@sps/ui-adapter";
import {
  api,
  privateMediaPath,
  type TPrivateMediaTarget,
} from "@sps/rbac/models/subject/sdk/client";
import type { IPrivateChatAttachment } from "@sps/social/models/message/sdk/model";
import type { IChatAttachmentDownload } from "../interface";

interface IProps {
  subjectId: string;
  threadId: string;
  messageId: string;
  attachments: IPrivateChatAttachment[];
  language: string;
  layout?: "message" | "rail" | "gallery";
  onDownload?: IChatAttachmentDownload;
}

export function PrivateMessageAttachments(props: IProps) {
  const ru = props.language === "ru";
  if (!props.layout || props.layout === "message") {
    return (
      <MessageAttachmentList
        items={props.attachments}
        language={props.language}
        label={ru ? "Вложения" : "Attachments"}
        itemId={(file) => file.id}
        isPhoto={(file) => getFilePreviewKind(file) === "image"}
      >
        {(attachment) => (
          <AttachmentPreview {...props} attachment={attachment} />
        )}
      </MessageAttachmentList>
    );
  }
  return (
    <ul
      aria-label={ru ? "Вложения" : "Attachments"}
      className="grid min-w-0 gap-2"
    >
      {props.attachments.map((attachment) => (
        <PrivateMessageAttachment
          key={`${props.subjectId}:${props.threadId}:${props.messageId}:${attachment.id}`}
          attachment={attachment}
          layout={props.layout}
          subjectId={props.subjectId}
          threadId={props.threadId}
          messageId={props.messageId}
          language={props.language}
          onDownload={props.onDownload}
        />
      ))}
    </ul>
  );
}

interface IAttachmentRowProps extends Pick<
  IProps,
  "subjectId" | "threadId" | "messageId" | "language" | "layout" | "onDownload"
> {
  attachment: IPrivateChatAttachment;
}

export const PrivateMessageAttachment = memo(function PrivateMessageAttachment(
  props: IAttachmentRowProps,
) {
  return (
    <li className="min-w-0 max-w-full">
      <AttachmentPreview {...props} />
    </li>
  );
});

function AttachmentPreview(props: IAttachmentRowProps) {
  const { id, source } = props.attachment;
  const target = useMemo<TPrivateMediaTarget | undefined>(() => {
    if (source === "chat") return ["files", id];
    if (props.onDownload) return;
    return ["work", props.subjectId, props.threadId, props.messageId, id];
  }, [
    id,
    source,
    props.onDownload,
    props.subjectId,
    props.threadId,
    props.messageId,
  ]);
  const download = useCallback(
    async (signal?: AbortSignal, maxBytes?: number) => {
      if (target) return api.privateMediaDownload({ target, signal, maxBytes });
      if (props.onDownload)
        return props.onDownload(props.messageId, id, signal, maxBytes);
      throw new Error("Media unavailable");
    },
    [target, props.onDownload, props.messageId, id],
  );
  return (
    <FilePreview
      name={props.attachment.name}
      language={props.language}
      mimeType={props.attachment.mimeType}
      layout={props.layout ?? "message"}
      streamSrc={target ? privateMediaPath(target) : undefined}
      onDownload={download}
    />
  );
}
