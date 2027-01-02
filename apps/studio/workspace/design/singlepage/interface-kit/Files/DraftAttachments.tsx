import { useCallback, useState } from "react";
import { FileCard } from "./FileCard";
import type {
  FileDropPosition,
  IDraftAttachmentsProps,
  IFileDropTarget,
} from "./interface";

export function DraftAttachments({
  files,
  onRemove,
  onReorder,
}: IDraftAttachmentsProps) {
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [target, setTarget] = useState<IFileDropTarget | null>(null);
  const start = useCallback((id: string) => {
    setDraggingId(id);
    setTarget(null);
  }, []);
  const end = useCallback(() => {
    setDraggingId(null);
    setTarget(null);
  }, []);
  const hover = useCallback(
    (id: string, position: FileDropPosition) => {
      if (!draggingId || id === draggingId) {
        setTarget(null);
        return;
      }
      setTarget((current) =>
        current?.id === id && current.position === position
          ? current
          : { id, position },
      );
    },
    [draggingId],
  );
  const drop = useCallback(
    (id: string, targetId: string, position: FileDropPosition) => {
      if (id === draggingId) onReorder(id, targetId, position);
      end();
    },
    [draggingId, onReorder, end],
  );
  const targetName = files.find((file) => file.id === target?.id)?.name;

  return (
    <>
      <ul
        aria-label="Файлы черновика"
        onDragOver={(event) => {
          if (draggingId) event.preventDefault();
        }}
        onDragLeave={(event) => {
          if (
            !(event.relatedTarget instanceof Node) ||
            !event.currentTarget.contains(event.relatedTarget)
          )
            setTarget(null);
        }}
        onDrop={(event) => {
          if (!draggingId || !target) return;
          event.preventDefault();
          drop(
            event.dataTransfer.getData("text/plain"),
            target.id,
            target.position,
          );
        }}
        className="mb-2 flex w-full min-w-0 gap-2 overflow-x-auto overscroll-x-contain p-1.5"
      >
        {files.map((file, index) => (
          <FileCard
            key={file.id}
            file={file}
            onRemove={onRemove}
            earlier={
              index > 0
                ? () => onReorder(file.id, files[index - 1].id, "before")
                : undefined
            }
            later={
              index < files.length - 1
                ? () => onReorder(file.id, files[index + 1].id, "after")
                : undefined
            }
            dragging={file.id === draggingId}
            dragActive={draggingId !== null}
            dropPosition={target?.id === file.id ? target.position : undefined}
            onDragStart={start}
            onDragTarget={hover}
            onDragEnd={end}
            onDrop={drop}
          />
        ))}
      </ul>
      <span role="status" className="sr-only">
        {targetName && target
          ? `Вставить ${target.position === "before" ? "перед" : "после"} ${targetName}`
          : ""}
      </span>
    </>
  );
}
