"use client";

import { api } from "@sps/rbac/models/subject/sdk/client";
import type { IPublicationFile } from "@sps/rbac/models/subject/sdk/model";
import { settingsFormStyles } from "@sps/shared-ui-shadcn";
import { FilePreview } from "@sps/ui-adapter";
import { memo, useCallback, useId } from "react";
import { publicationText } from "../dictionary";

export interface ISelectedFile {
  id: string;
  file: File;
}

interface IAttachmentsProps {
  language: string;
  saved: IPublicationFile[];
  selected: ISelectedFile[];
  onSelect: (files: ISelectedFile[]) => void;
  onRemove: (id: string) => void;
}

interface ISavedAttachmentProps {
  language: string;
  file: IPublicationFile;
}

const SavedAttachment = memo(function SavedAttachment({
  file,
  language,
}: ISavedAttachmentProps) {
  const download = useCallback(
    (signal?: AbortSignal, maxBytes?: number) =>
      api.privateMediaDownload({
        target: ["files", file.id],
        signal,
        maxBytes,
      }),
    [file.id],
  );
  return (
    <li>
      <FilePreview
        name={file.name}
        mimeType={file.mimeType}
        layout="row"
        language={language}
        onDownload={download}
      />
    </li>
  );
});

export function Attachments({
  language,
  saved,
  selected,
  onSelect,
  onRemove,
}: IAttachmentsProps) {
  const titleId = useId();
  const helpId = useId();
  const text = publicationText(language);
  return (
    <section className="grid gap-3" aria-labelledby={titleId}>
      <h4 id={titleId} className="font-semibold">
        {text.fileHeading}
      </h4>
      <p className="text-sm text-muted-foreground" id={helpId}>
        {text.fileHelp}
      </p>
      {saved.length + selected.length > 0 && (
        <ul className="grid gap-2">
          {saved.map((file) => (
            <SavedAttachment key={file.id} file={file} language={language} />
          ))}
          {selected.map(({ file, id }) => (
            <li
              key={id}
              className="flex flex-wrap items-center justify-between gap-2"
            >
              <FilePreview
                layout="row"
                name={file.name}
                mimeType={file.type}
                localFile={file}
                language={language}
              />
              <button
                type="button"
                className={settingsFormStyles.secondary}
                onClick={() => onRemove(id)}
                aria-label={text.removeFile + " · " + file.name}
              >
                {text.removeFile}
              </button>
            </li>
          ))}
        </ul>
      )}
      <label className={settingsFormStyles.label}>
        {text.fileLabel}
        <input
          className={settingsFormStyles.field}
          type="file"
          multiple
          aria-describedby={helpId}
          onChange={(event) => {
            const files = Array.from(
              event.currentTarget.files ?? [],
              (file) => ({ id: crypto.randomUUID(), file }),
            );
            onSelect(files);
            event.currentTarget.value = "";
          }}
        />
      </label>
    </section>
  );
}
