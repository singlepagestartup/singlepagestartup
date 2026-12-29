import { memo, useCallback, useEffect, useId, useRef, useState } from "react";
import { Button } from "@sps/shared-ui-shadcn";
import { Component as SharedIcon } from "../icon";
import type { IPreviewRecord, IRecordTableProps } from "./interface";

const deletedAt = "2026-12-24T11:24:00.000Z";
const date = new Intl.DateTimeFormat("ru-RU", {
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "UTC",
});

export function DeletedNotice() {
  return (
    <p className="mt-4 flex flex-wrap items-center gap-2 rounded-md bg-muted p-3 text-sm">
      <SharedIcon variant="phosphor" name="trash" />
      <span>
        Удалено{" "}
        <time dateTime={deletedAt}>{date.format(new Date(deletedAt))} UTC</time>
        . Только просмотр.
      </span>
    </p>
  );
}

interface IRowProps {
  record: IPreviewRecord;
  module: string;
  model: string;
  relation?: string;
  deleted: boolean;
  restore: boolean;
  destroy: boolean;
  onAction: (
    action: "view" | "restore" | "destroy",
    record: IPreviewRecord,
  ) => void;
}

const Row = memo(function Row({
  record,
  module,
  model,
  relation,
  deleted,
  restore,
  destroy,
  onAction,
}: IRowProps) {
  const stamp = deleted ? deletedAt : record.updatedAt;
  const className =
    "grid gap-3 border-t border-border p-4 first:border-t-0 md:table-row";
  const cells = (
    <>
      <td className="min-w-0 md:p-4">
        <button
          type="button"
          className="flex items-center gap-2 text-left font-medium hover:underline focus-visible:outline-ring"
          onClick={() => onAction("view", record)}
        >
          <SharedIcon
            variant="phosphor"
            name="eye"
            className="shrink-0 text-muted-foreground"
          />
          <span className="[overflow-wrap:anywhere]">{record.adminTitle}</span>
        </button>
        <span className="mt-1 block pl-7 text-xs text-muted-foreground [overflow-wrap:anywhere]">
          {record.slug}
        </span>
      </td>
      <td className="text-sm text-muted-foreground md:px-4 md:py-3">
        <span className="md:hidden">{deleted ? "Удалено " : "Изменено "}</span>
        <time dateTime={stamp}>{date.format(new Date(stamp))} UTC</time>
      </td>
      {deleted && (restore || destroy) && (
        <td className="md:p-4">
          <div className="grid grid-cols-1 gap-2 md:flex md:flex-wrap md:justify-end">
            {restore && (
              <Button
                className="min-h-10 justify-start gap-2 whitespace-normal md:w-auto"
                size="sm"
                onClick={() => onAction("restore", record)}
              >
                <SharedIcon variant="phosphor" name="arrow-left" />
                Восстановить
              </Button>
            )}
            {destroy && (
              <Button
                className="min-h-10 justify-start gap-2 whitespace-normal text-destructive hover:text-destructive md:w-auto"
                variant="ghost"
                size="sm"
                onClick={() => onAction("destroy", record)}
              >
                <SharedIcon variant="phosphor" name="trash" />
                Удалить навсегда
              </Button>
            )}
          </div>
        </td>
      )}
    </>
  );
  return relation ? (
    <tr
      className={className}
      data-id={record.id}
      data-module={module}
      data-relation={relation}
      data-variant="admin-v2-table"
    >
      {cells}
    </tr>
  ) : (
    <tr
      className={className}
      data-id={record.id}
      data-module={module}
      data-model={model}
      data-variant="admin-v2-table"
    >
      {cells}
    </tr>
  );
});

export function RecordTable({
  module,
  model,
  title,
  records,
  relation,
  empty,
  deleted = false,
  permissions = "full",
  outcome = "success",
  confirmDestroy,
}: IRecordTableProps) {
  const canView = permissions !== "none";
  const restore = permissions === "full" || permissions === "restore";
  const destroy = permissions === "full" || permissions === "destroy";
  const [removed, setRemoved] = useState(deleted && canView);
  const [hidden, setHidden] = useState(
    () => new Set(records.slice(-2).map((row) => row.id)),
  );
  const [destroyed, setDestroyed] = useState<string[]>([]);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [selection, setSelection] = useState<
    { record: IPreviewRecord; action: "view" | "destroy" } | undefined
  >(
    confirmDestroy && removed && destroy && !empty && records.length
      ? { record: records.slice(-2)[0], action: "destroy" }
      : undefined,
  );
  const dialog = useRef<HTMLDialogElement>(null);
  const toggle = useRef<HTMLInputElement>(null);
  const titleId = useId();
  useEffect(() => {
    if (selection) {
      dialog.current?.showModal();
    }
  }, [selection]);
  const handleAction = useCallback<IRowProps["onAction"]>(
    (action, record) => {
      setMessage("");
      setError("");
      if (action !== "restore") {
        setSelection({ action, record });
        return;
      }
      if (outcome === "conflict") {
        setError(
          "Не удалось восстановить запись. Её ключ уже использует другая запись.",
        );
        return;
      }
      setHidden((previous) => {
        const next = new Set(previous);
        next.delete(record.id);
        return next;
      });
      setMessage("Запись восстановлена и доступна в основном списке.");
      toggle.current?.focus();
    },
    [outcome],
  );
  const rows = empty
    ? []
    : records.filter(
        (row) => hidden.has(row.id) === removed && !destroyed.includes(row.id),
      );
  const isDestroy = selection?.action === "destroy";
  function confirm() {
    if (!selection || !isDestroy || !destroy) return;
    if (outcome === "error") {
      setError(
        "Не удалось удалить запись. Она осталась в разделе «Удалённые».",
      );
      return;
    }
    setDestroyed((previous) => [...previous, selection.record.id]);
    dialog.current?.close();
    setMessage("Запись удалена навсегда на этой установке.");
    toggle.current?.focus();
  }
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <h2 className="flex flex-wrap items-center gap-2 text-xl font-semibold">
          {title}
          <span
            className="rounded-full bg-background px-2.5 py-1 text-sm font-medium tabular-nums"
            aria-label="Количество записей"
          >
            {rows.length}
          </span>
        </h2>
        {canView && (
          <label className="flex min-h-10 cursor-pointer items-center gap-2 text-sm font-medium">
            <input
              ref={toggle}
              type="checkbox"
              className="size-4 accent-default"
              checked={removed}
              onChange={(event) => {
                setRemoved(event.currentTarget.checked);
                setMessage("");
                setError("");
              }}
            />
            Удалённые
          </label>
        )}
      </div>
      {removed && (
        <p className="mt-2 text-sm text-muted-foreground">
          {relation
            ? "Удалённые размещения в статье. Сами виджеты сохраняются."
            : "Чтобы отредактировать запись, сначала восстановите её."}
        </p>
      )}
      <div role="status" className="mt-3 text-sm empty:hidden">
        {message}
      </div>
      {!isDestroy && error && (
        <p
          role="alert"
          className="mt-4 rounded-md bg-destructive-surface p-3 text-sm text-destructive"
        >
          {error}
        </p>
      )}
      <div className="mt-4 overflow-hidden rounded-xl border border-border bg-card">
        {rows.length ? (
          <table
            className="block w-full text-left text-sm md:table"
            aria-label={removed ? "Удалённые" : title}
          >
            <thead className="hidden border-b border-border bg-muted text-xs text-muted-foreground md:table-header-group">
              <tr>
                <th scope="col" className="px-4 py-3">
                  Название
                </th>
                <th scope="col" className="px-4 py-3">
                  {removed ? "Удалено" : "Изменено"}
                </th>
                {removed && (restore || destroy) && (
                  <th className="px-4 py-3 text-right" scope="col">
                    Действия
                  </th>
                )}
              </tr>
            </thead>
            <tbody className="block md:table-row-group">
              {rows.map((record) => (
                <Row
                  key={record.id}
                  record={record}
                  module={module}
                  model={model}
                  relation={relation}
                  deleted={removed}
                  restore={restore}
                  destroy={destroy}
                  onAction={handleAction}
                />
              ))}
            </tbody>
          </table>
        ) : (
          <p
            role="status"
            className="p-8 text-center text-sm text-muted-foreground"
          >
            {removed ? "Удалённых записей нет." : "Записей нет."}
          </p>
        )}
      </div>
      <dialog
        ref={dialog}
        aria-labelledby={titleId}
        className="m-auto max-h-[85dvh] w-[calc(100%-2rem)] max-w-xl rounded-xl bg-card p-5 text-foreground shadow-xl backdrop:bg-black/50"
        onClose={() => {
          setSelection(undefined);
          setError("");
        }}
      >
        {selection && (
          <>
            <h3
              id={titleId}
              className="text-lg font-semibold [overflow-wrap:anywhere]"
            >
              {isDestroy ? "Удалить навсегда?" : selection.record.adminTitle}
            </h3>
            {isDestroy ? (
              <>
                <p className="mt-3 text-sm [overflow-wrap:anywhere]">
                  Запись «{selection.record.adminTitle}» будет удалена только на
                  этой установке. Восстановить запись будет нельзя. Копии на
                  других установках сохранятся.
                </p>
                {error && (
                  <p role="alert" className="mt-3 text-sm text-destructive">
                    {error}
                  </p>
                )}
              </>
            ) : (
              <>
                {removed && <DeletedNotice />}
                <div className="mt-4 max-h-[45dvh] overflow-y-auto">
                  {selection.record.details}
                </div>
              </>
            )}
            <div className="mt-5 flex flex-wrap justify-end gap-2">
              <Button
                className="w-auto"
                variant="outline"
                onClick={() => dialog.current?.close()}
              >
                {isDestroy ? "Отмена" : "Закрыть"}
              </Button>
              {isDestroy && (
                <Button
                  className="w-auto"
                  variant="destructive"
                  onClick={confirm}
                >
                  Удалить навсегда
                </Button>
              )}
            </div>
          </>
        )}
      </dialog>
    </>
  );
}
