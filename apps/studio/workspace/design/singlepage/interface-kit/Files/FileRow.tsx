import { memo } from "react";
import { Button, Icon } from "../primitives";
import { FilePreview } from "./Preview";
import type { IFileRowProps, ILocalFile } from "./interface";

export function FileList({
  files,
  label,
  onRemove,
}: {
  files: ILocalFile[];
  label: string;
  onRemove?: IFileRowProps["onRemove"];
}) {
  return (
    <ul
      aria-label={label}
      className="min-w-0 divide-y divide-[var(--workspace-brand-line)] overflow-hidden rounded-xl border border-[var(--workspace-brand-line)] bg-[var(--workspace-brand-surface)]"
    >
      {files.map((file) => (
        <FileRow key={file.id} file={file} onRemove={onRemove} />
      ))}
    </ul>
  );
}

export const FileRow = memo(function FileRow({
  file,
  onRemove,
}: IFileRowProps) {
  return (
    <li
      data-file-id={file.id}
      className="@container/file-row relative flex min-w-0 items-center gap-2 transition-colors has-[:enabled]:hover:bg-[var(--workspace-brand-background)] has-[button:first-child:focus-visible]:outline-2 has-[button:first-child:focus-visible]:-outline-offset-2 has-[button:first-child:focus-visible]:outline-[var(--workspace-brand-focus)]"
    >
      <FilePreview file={file} />
      {onRemove && (
        <Button
          variant="dangerIcon"
          className="relative mr-2"
          aria-label={`Убрать файл ${file.name}`}
          onClick={() => onRemove(file.id)}
        >
          <Icon name="x" />
        </Button>
      )}
    </li>
  );
});
