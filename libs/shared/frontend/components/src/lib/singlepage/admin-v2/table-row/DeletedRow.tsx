"use client";

import { memo, useContext, useState } from "react";
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@sps/shared-ui-shadcn";
import { Eye, RotateCcw, Trash2 } from "lucide-react";
import { DeletedRecords, Permission } from "../table-controller/Access";
import { DeletedRecord } from "../card/DeletedRecord";
import { useTableContext } from "../table-controller/Context";

interface IDeletedRow {
  id: string;
  deletedAt?: string | Date | null;
  adminTitle?: string;
  slug?: string;
  variant?: string;
}

interface IDeletedRowProps {
  data: IDeletedRow;
  language: string;
  readOnly?: boolean;
}

type Action = "restore" | "destroy";

export const DeletedRow = memo(function DeletedRow({
  data,
  language,
  readOnly,
}: IDeletedRowProps) {
  const api = useContext(DeletedRecords);
  if (!api || !data.deletedAt) return null;
  // A new deletion of the same ID must invalidate the previous confirmation.
  const version = new Date(data.deletedAt).getTime();
  const path = api.route + "/trash/" + encodeURIComponent(data.id);
  return (
    <Permission method="GET" route={path}>
      {(details) =>
        readOnly ? (
          <Actions
            key={version}
            language={language}
            data={data}
            details={details}
          />
        ) : (
          <Permission method="POST" route={path + "/restore"}>
            {(restore) => (
              <Permission method="DELETE" route={path}>
                {(destroy) => (
                  <Actions
                    key={version}
                    language={language}
                    data={data}
                    details={details}
                    restore={restore}
                    destroy={destroy}
                  />
                )}
              </Permission>
            )}
          </Permission>
        )
      }
    </Permission>
  );
});

function Actions({
  language,
  data,
  details,
  restore,
  destroy,
}: IDeletedRowProps & {
  details?: boolean;
  restore?: boolean;
  destroy?: boolean;
}) {
  const api = useContext(DeletedRecords)!;
  const { setState } = useTableContext() ?? {};
  const restoreRecord = api.restore();
  const destroyRecord = api.destroy();
  const [dialog, setDialog] = useState<Action | "details" | null>(null);
  const [pending, setPending] = useState<Action | null>(null);
  const [error, setError] = useState<string>();
  const ru = language === "ru";
  const date = new Date(data.deletedAt!);
  const valid = Number.isFinite(date.getTime());
  const title = data.adminTitle || data.slug || data.id;
  const canConfirm =
    dialog === "restore" ? restore : dialog === "destroy" ? destroy : false;
  const restoreLabel = ru ? "Восстановить" : "Restore";
  const destroyLabel = ru ? "Удалить навсегда" : "Delete permanently";
  const detailsLabel = ru ? "Открыть карточку" : "View details";

  function open(action: Action | "details" | null) {
    if (pending) return;
    setError(undefined);
    setDialog(action);
  }

  async function submit() {
    if (!valid || pending || !canConfirm || !dialog || dialog === "details")
      return;
    setPending(dialog);
    setError(undefined);
    const input = { id: data.id, deletedAt: date.toISOString() };
    try {
      if (dialog === "restore") await restoreRecord.mutateAsync(input);
      else await destroyRecord.mutateAsync({ ...input, confirm: true });
      const notice =
        dialog === "restore"
          ? ru
            ? "Запись восстановлена."
            : "Record restored."
          : ru
            ? "Запись удалена навсегда на этой установке."
            : "Record permanently deleted on this installation.";
      setState?.((previous) =>
        previous.deleted ? { ...previous, deletionNotice: notice } : previous,
      );
      setDialog(null);
    } catch (reason) {
      if (
        reason &&
        typeof reason === "object" &&
        "status" in reason &&
        reason.status === 409
      ) {
        setError(
          ru
            ? "Состояние записи или её связей изменилось. Обновите список."
            : "The record or its links have changed. Refresh the list.",
        );
      } else {
        setError(
          ru
            ? "Не удалось выполнить действие. Проверьте права и повторите попытку."
            : "Couldn’t complete the action. Check your permissions and try again.",
        );
      }
    } finally {
      setPending(null);
    }
  }

  return (
    <article className="flex flex-col gap-4 rounded-lg border border-border bg-card p-4 shadow-sm @3xl:flex-row @3xl:items-center">
      <div className="min-w-0 flex-1 space-y-1">
        <h3 className="truncate font-medium" title={title}>
          {title}
        </h3>
        {title !== data.id && (
          <p className="break-all font-mono text-xs text-muted-foreground">
            {data.id}
          </p>
        )}
        <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
          {data.variant && (
            <span className="rounded bg-muted px-2 py-1">{data.variant}</span>
          )}
          {valid && (
            <time dateTime={date.toISOString()}>
              {ru ? "Удалено" : "Deleted"} {date.toLocaleString(language)}
            </time>
          )}
        </div>
      </div>
      <div className="grid min-w-0 grid-cols-1 gap-2 @lg:flex @lg:items-center">
        {details && (
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="min-h-10 justify-start gap-2 whitespace-normal @lg:w-10 @lg:justify-center @lg:px-0"
            aria-label={detailsLabel}
            title={detailsLabel}
            onClick={() => open("details")}
          >
            <Eye className="size-4 shrink-0" aria-hidden="true" />
            <span className="@lg:hidden">{detailsLabel}</span>
          </Button>
        )}
        {restore && (
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="min-h-10 justify-start gap-2 whitespace-normal @lg:w-auto"
            disabled={!valid || !!pending}
            onClick={() => open("restore")}
          >
            <RotateCcw className="size-4 shrink-0" aria-hidden="true" />
            {restoreLabel}
          </Button>
        )}
        {destroy && (
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="min-h-10 justify-start gap-2 whitespace-normal text-destructive hover:text-destructive @lg:w-auto"
            disabled={!valid || !!pending}
            onClick={() => open("destroy")}
          >
            <Trash2 className="size-4 shrink-0" aria-hidden="true" />
            {destroyLabel}
          </Button>
        )}
      </div>
      <Dialog
        open={dialog !== null}
        onOpenChange={(show) => {
          if (!show) open(null);
        }}
      >
        <DialogContent className="max-h-[85dvh] w-[calc(100%-2rem)] overflow-y-auto rounded-lg">
          <DialogTitle className="break-words pr-6">
            {dialog === "details"
              ? title
              : dialog === "restore"
                ? restoreLabel
                : destroyLabel}
          </DialogTitle>
          <DialogDescription className="break-all font-mono text-xs">
            {data.id}
          </DialogDescription>
          {dialog === "details" ? (
            <DeletedRecord id={data.id} api={api} language={language} />
          ) : (
            <>
              <p className="break-words font-medium">{title}</p>
              <p className="text-sm text-muted-foreground">
                {dialog === "restore"
                  ? ru
                    ? "Запись вернётся в обычный список с учётом действующих прав доступа."
                    : "The record will return to the regular list with its current access rules."
                  : ru
                    ? "Восстановить запись будет нельзя. На других серверах её нужно удалить отдельно."
                    : "This permanently removes the record on this installation only. Other servers require separate removal."}
              </p>
              {(error || !canConfirm) && (
                <p role="alert" className="text-sm text-destructive">
                  {error ??
                    (ru
                      ? "Нет разрешения на это действие."
                      : "You don’t have permission for this action.")}
                </p>
              )}
              <div className="flex flex-wrap justify-end gap-2">
                <Button
                  type="button"
                  autoFocus
                  variant="outline"
                  disabled={!!pending}
                  onClick={() => open(null)}
                >
                  {ru ? "Отмена" : "Cancel"}
                </Button>
                <Button
                  type="button"
                  variant={dialog === "destroy" ? "destructive" : "default"}
                  disabled={!!pending || !canConfirm}
                  onClick={submit}
                >
                  {pending
                    ? ru
                      ? "Выполняется…"
                      : "Working…"
                    : dialog === "restore"
                      ? restoreLabel
                      : destroyLabel}
                </Button>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </article>
  );
}
