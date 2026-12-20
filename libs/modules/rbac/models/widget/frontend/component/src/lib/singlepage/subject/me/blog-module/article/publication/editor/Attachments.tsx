"use client";

import {
  api as subjectApi,
  privateMediaPath,
} from "@sps/rbac/models/subject/sdk/client";
import type { IPublicationFile } from "@sps/rbac/models/subject/sdk/model";
import { getFilePreviewKind } from "@sps/shared-frontend-client-utils";
import { Button, settingsFormStyles } from "@sps/shared-ui-shadcn";
import { FilePreview } from "@sps/ui-adapter";
import { FileUp, X } from "lucide-react";
import { memo, useCallback, useId, useRef, useState } from "react";
import { publicationText } from "../dictionary";
import { variant } from "./interface";

export interface ISelectedFile {
  id: string;
  file: File;
}

interface IAttachmentsProps {
  language: string;
  saved: IPublicationFile[];
  selected: ISelectedFile[];
  disabled: boolean;
  onSelect: (files: ISelectedFile[]) => void;
  onRemove: (id: string) => void;
}

interface ISavedAttachmentProps {
  language: string;
  file: IPublicationFile;
}

interface IQueuedAttachmentProps extends ISelectedFile {
  language: string;
  disabled: boolean;
  onRemove: (id: string) => void;
}

const SavedAttachment = memo(function SavedAttachment({
  file,
  language,
}: ISavedAttachmentProps) {
  const download = useCallback(
    (signal?: AbortSignal, maxBytes?: number) =>
      subjectApi.privateMediaDownload({
        target: ["files", file.id],
        signal,
        maxBytes,
      }),
    [file.id],
  );
  return (
    <li
      data-module="file-storage"
      data-model="file"
      data-id={file.id}
      data-variant={variant}
    >
      <FilePreview
        name={file.name}
        mimeType={file.mimeType}
        streamSrc={
          getFilePreviewKind(file) === "video"
            ? privateMediaPath(["files", file.id])
            : undefined
        }
        videoPlaybackOnly
        layout="row"
        language={language}
        onDownload={download}
      />
    </li>
  );
});

const QueuedAttachment = memo(function QueuedAttachment({
  id,
  file,
  language,
  disabled,
  onRemove,
}: IQueuedAttachmentProps) {
  const text = publicationText(language);
  return (
    <li className="grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-2">
      <FilePreview
        layout="row"
        name={file.name}
        mimeType={file.type}
        localFile={file}
        language={language}
      />
      <Button
        type="button"
        variant="outline"
        size="icon"
        className="size-11 rounded-xl text-muted-foreground hover:text-foreground"
        onClick={() => onRemove(id)}
        disabled={disabled}
        aria-label={`${text.removeFile} «${file.name}»`}
      >
        <X aria-hidden="true" className="size-4" />
      </Button>
    </li>
  );
});

export function Attachments({
  language,
  saved,
  selected,
  disabled,
  onSelect,
  onRemove,
}: IAttachmentsProps) {
  const titleId = useId();
  const helpId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const pickerRef = useRef<HTMLButtonElement>(null);
  const [dragging, setDragging] = useState(false);
  const text = publicationText(language);
  const remove = useCallback(
    (id: string) => {
      onRemove(id);
      pickerRef.current?.focus();
    },
    [onRemove],
  );

  function add(files: FileList | null) {
    if (!disabled && files?.length) {
      onSelect(
        Array.from(files, (file) => ({ id: crypto.randomUUID(), file })),
      );
    }
  }

  return (
    <section className="grid min-w-0 gap-3" aria-labelledby={titleId}>
      <div className="grid gap-1">
        <h4 id={titleId} className="text-sm font-semibold">
          {text.fileHeading}
        </h4>
        <p className="text-sm text-muted-foreground" id={helpId}>
          {text.fileHelp}
        </p>
      </div>
      <div
        data-dragging={!disabled && dragging}
        className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-dashed border-border bg-muted/30 p-3 transition-colors data-[dragging=true]:border-primary data-[dragging=true]:bg-primary/10 sm:px-4"
        onDragOver={(event) => {
          if (!event.dataTransfer.types.includes("Files")) return;
          event.preventDefault();
          event.dataTransfer.dropEffect = disabled ? "none" : "copy";
          setDragging(!disabled);
        }}
        onDragLeave={(event) => {
          if (
            !(event.relatedTarget instanceof Node) ||
            !event.currentTarget.contains(event.relatedTarget)
          )
            setDragging(false);
        }}
        onDrop={(event) => {
          if (!event.dataTransfer.files.length) return;
          event.preventDefault();
          setDragging(false);
          add(event.dataTransfer.files);
        }}
      >
        <span className="flex min-w-0 items-center gap-3 text-sm text-muted-foreground">
          <span className="grid size-9 shrink-0 place-items-center rounded-lg border border-border bg-background text-foreground">
            <FileUp aria-hidden="true" className="size-4" />
          </span>
          {text.fileDrop}
        </span>
        <Button
          ref={pickerRef}
          type="button"
          variant="outline"
          className={settingsFormStyles.secondary}
          disabled={disabled}
          aria-describedby={helpId}
          onClick={() => inputRef.current?.click()}
        >
          {text.fileLabel}
        </Button>
        <input
          ref={inputRef}
          type="file"
          multiple
          hidden
          disabled={disabled}
          aria-label={text.fileLabel}
          onChange={(event) => {
            add(event.currentTarget.files);
            event.currentTarget.value = "";
          }}
        />
      </div>
      {saved.length + selected.length > 0 && (
        <ul className="grid gap-2">
          {saved.map((file) => (
            <SavedAttachment key={file.id} file={file} language={language} />
          ))}
          {selected.map(({ file, id }) => (
            <QueuedAttachment
              key={id}
              id={id}
              file={file}
              language={language}
              disabled={disabled}
              onRemove={remove}
            />
          ))}
        </ul>
      )}
    </section>
  );
}
