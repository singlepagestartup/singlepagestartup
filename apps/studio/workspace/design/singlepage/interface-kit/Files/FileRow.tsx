import { memo } from "react";
import { Button, Icon } from "../primitives";
import { FilePreview } from "./Preview";
import type { IFileRowProps } from "./interface";

export const FileRow = memo(function FileRow({
  file,
  onRemove,
}: IFileRowProps) {
  return (
    <li
      data-file-id={file.id}
      className="@container/file-row flex min-w-0 items-center gap-2 rounded-xl border border-[var(--workspace-brand-line)] bg-[var(--workspace-brand-surface)] p-2"
    >
      <FilePreview file={file} />
      {onRemove && (
        <Button
          variant="dangerIcon"
          aria-label={`Remove ${file.name} from selection`}
          onClick={() => onRemove(file.id)}
        >
          <Icon name="x" />
        </Button>
      )}
    </li>
  );
});
