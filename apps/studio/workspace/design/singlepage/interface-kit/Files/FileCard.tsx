import { memo } from "react";
import { formatFileSize } from "./utils";
import { Button, Icon, kit } from "../primitives";
import { FilePreview } from "./Preview";
import type { IFileCardProps } from "./interface";

export const FileCard = memo(function FileCard({
  file,
  earlier,
  later,
  onRemove,
  dragging,
  dragActive,
  dropPosition,
  onDragStart,
  onDragTarget,
  onDragEnd,
  onDrop,
}: IFileCardProps) {
  return (
    <li
      data-file-id={file.id}
      data-drop-position={dropPosition}
      draggable={!!onDragStart}
      onDragStart={(event) => {
        if (!onDragStart) return;
        event.dataTransfer.setData("text/plain", file.id);
        event.dataTransfer.effectAllowed = "move";
        onDragStart(file.id);
      }}
      onDragOver={(event) => {
        if (!dragActive) return;
        event.preventDefault();
        event.dataTransfer.dropEffect = "move";
        const bounds = event.currentTarget.getBoundingClientRect();
        onDragTarget?.(
          file.id,
          event.clientX < bounds.left + bounds.width / 2 ? "before" : "after",
        );
      }}
      onDragEnd={onDragEnd}
      onDrop={(event) => {
        if (!dragActive) return;
        event.preventDefault();
        event.stopPropagation();
        const bounds = event.currentTarget.getBoundingClientRect();
        onDrop?.(
          event.dataTransfer.getData("text/plain"),
          file.id,
          event.clientX < bounds.left + bounds.width / 2 ? "before" : "after",
        );
      }}
      className={`relative w-36 shrink-0 rounded-xl border border-[var(--workspace-brand-line)] bg-[var(--workspace-brand-background)]/30 p-2 sm:w-40 ${onDragStart ? "cursor-grab active:cursor-grabbing" : ""} ${dragging ? "opacity-40" : ""}`}
    >
      {dropPosition && (
        <span
          aria-hidden="true"
          data-drop-indicator={dropPosition}
          className={`pointer-events-none absolute inset-y-0 z-20 w-1 rounded-full bg-[var(--workspace-brand-accent)] ${dropPosition === "before" ? "-left-1.5" : "-right-1.5"}`}
        />
      )}
      {onRemove && (
        <button
          type="button"
          aria-label={`Убрать файл ${file.name}`}
          onClick={() => onRemove(file.id)}
          className={`absolute right-1 top-1 z-10 grid size-8 cursor-pointer place-items-center rounded-full border border-[var(--workspace-brand-line)] bg-[var(--workspace-brand-primary)] text-[var(--workspace-brand-on-primary)] transition-colors hover:bg-[var(--workspace-brand-danger)] hover:text-white focus-visible:bg-[var(--workspace-brand-danger)] focus-visible:text-white active:brightness-90 pointer-coarse:size-11 motion-reduce:transition-none ${kit.focus}`}
        >
          <Icon name="x" className="size-4" />
        </button>
      )}
      <FilePreview file={file} layout="card" />
      <div className="flex items-center justify-between gap-1">
        <p className={`min-w-0 text-xs tabular-nums ${kit.muted}`}>
          {formatFileSize(file.size)}
        </p>
        {(earlier || later) && (
          <div className="flex">
            <Button
              variant="icon"
              className="size-8 pointer-coarse:size-10"
              aria-label={`Переместить ${file.name} раньше`}
              onClick={earlier}
              disabled={!earlier}
            >
              <Icon name="caret-left" />
            </Button>
            <Button
              variant="icon"
              className="size-8 pointer-coarse:size-10"
              aria-label={`Переместить ${file.name} позже`}
              onClick={later}
              disabled={!later}
            >
              <Icon name="caret-right" />
            </Button>
          </div>
        )}
      </div>
    </li>
  );
});
