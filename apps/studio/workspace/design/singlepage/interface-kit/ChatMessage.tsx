import { useEffect, useRef, useState, type ReactNode } from "react";
import { Copy } from "lucide-react";
import { ConfirmationDialog } from "./Confirmation";
import { Button, Icon, kit } from "./primitives";
import { FileList, type ILocalFile } from "./Files";

const action = "size-11 rounded-full pointer-fine:size-8";
const clock = new Intl.DateTimeFormat("ru-RU", {
  hour: "2-digit",
  minute: "2-digit",
});
export function messageTime() {
  return clock.format(new Date());
}

interface IChatMessageProps {
  own?: boolean;
  time: string;
  model?: string;
  text: string;
  files?: ILocalFile[];
  onEdit?: (text: string) => void;
  onDelete?: () => void;
  busy?: boolean;
  children?: ReactNode;
}

export function ChatMessage({
  own,
  time,
  model,
  text,
  files,
  onEdit,
  onDelete,
  busy,
  children,
}: IChatMessageProps) {
  const [copy, setCopy] = useState<"done" | "failed">();
  const [edit, setEdit] = useState<string>();
  const [confirm, setConfirm] = useState(false);
  const editTrigger = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!copy) return;
    const timer = setTimeout(() => setCopy(undefined), 1800);
    return () => clearTimeout(timer);
  }, [copy]);
  const copyLabel =
    copy === "done" ? "Сообщение скопировано" : "Скопировать сообщение";
  const closeEdit = () => {
    setEdit(undefined);
    requestAnimationFrame(() => editTrigger.current?.focus());
  };
  return (
    <article
      aria-label={own ? "Ваше сообщение" : "Ответ ассистента"}
      className={`group/message relative flex ${files?.length ? "w-96" : "w-fit"} min-w-0 max-w-[96%] items-start gap-1.5 @md/timeline:max-w-[min(75%,42rem)] ${own ? "ml-auto flex-row-reverse" : "mr-auto"}`}
    >
      <span
        aria-hidden="true"
        className={`sticky top-3 hidden size-8 @[18rem]/timeline:grid shrink-0 place-items-center rounded-full ${own ? "bg-[var(--workspace-brand-line)] text-[var(--workspace-brand-muted)]" : "bg-[var(--workspace-brand-accent)] text-[var(--workspace-brand-on-accent)]"}`}
      >
        <Icon name={own ? "user" : "robot"} size={16} />
      </span>
      <div
        data-chat-bubble={own ? "own" : "reply"}
        className={`min-w-0 flex-1 rounded-2xl border px-3 py-1.5 shadow-sm [overflow-wrap:anywhere] ${own ? "rounded-br-sm border-[var(--workspace-brand-accent)]/30 bg-[var(--workspace-brand-accent)]/20" : "rounded-tl-sm border-[var(--workspace-brand-line)] bg-[var(--workspace-brand-surface)]"}`}
      >
        <header className="flex flex-wrap items-baseline gap-x-2 text-xs leading-5">
          <span className="font-semibold">{own ? "Вы" : "Ассистент"}</span>
          {model && <span className={kit.muted}>{model}</span>}
        </header>
        <div className="grid min-w-0 gap-2 py-1 text-sm leading-[22px] @[22rem]/timeline:text-base @[22rem]/timeline:leading-6">
          {edit !== undefined ? (
            <form
              className="grid gap-2"
              onSubmit={(event) => {
                event.preventDefault();
                if (!edit.trim()) return;
                onEdit?.(edit.trim());
                closeEdit();
              }}
            >
              <textarea
                autoFocus
                aria-label="Текст сообщения"
                className={kit.field}
                maxLength={2000}
                value={edit}
                rows={3}
                onChange={(event) => setEdit(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Escape") closeEdit();
                }}
              />
              <div className="flex flex-wrap justify-end gap-2">
                <Button variant="plain" onClick={closeEdit}>
                  Отмена
                </Button>
                <Button type="submit" disabled={!edit.trim()}>
                  Сохранить
                </Button>
              </div>
            </form>
          ) : text || busy ? (
            <p className="whitespace-pre-wrap" aria-busy={busy}>
              {text || "Готовлю ответ…"}
              {busy && (
                <span
                  className="ml-1 inline-block h-4 w-1 bg-current motion-safe:animate-pulse"
                  aria-hidden="true"
                />
              )}
            </p>
          ) : null}
          {files?.length ? (
            <FileList files={files} label="Вложения отправленного сообщения" />
          ) : null}
          {children}
          {copy === "failed" && (
            <p role="status" className={`text-xs ${kit.muted}`}>
              Браузер запретил копирование. Выделите текст вручную.
            </p>
          )}
        </div>
        <footer className="flex flex-wrap items-center justify-end gap-x-2">
          {edit === undefined && !busy && (text || onDelete) && (
            <div
              className={`mr-auto flex flex-wrap items-center @md/timeline:pointer-fine:absolute @md/timeline:pointer-fine:bottom-0 @md/timeline:pointer-fine:w-max @md/timeline:pointer-fine:group-[&:not(:hover):not(:focus-within)]/message:opacity-0 ${own ? "@md/timeline:pointer-fine:right-full @md/timeline:pointer-fine:pr-1" : "@md/timeline:pointer-fine:left-full @md/timeline:pointer-fine:pl-1"}`}
            >
              {text && (
                <Button
                  aria-label={copyLabel}
                  title={copyLabel}
                  variant="icon"
                  className={action}
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(text);
                      setCopy("done");
                    } catch {
                      setCopy("failed");
                    }
                  }}
                >
                  {copy === "done" ? (
                    <Icon name="check" />
                  ) : (
                    <Copy aria-hidden="true" />
                  )}
                </Button>
              )}
              {text && onEdit && (
                <Button
                  variant="icon"
                  className={action}
                  ref={editTrigger}
                  aria-label="Изменить сообщение"
                  title="Изменить сообщение"
                  onClick={() => setEdit(text)}
                >
                  <Icon name="pencil-simple" />
                </Button>
              )}
              {onDelete && (
                <Button
                  variant="dangerIcon"
                  className={action}
                  aria-label="Удалить сообщение"
                  title="Удалить сообщение"
                  onClick={() => setConfirm(true)}
                >
                  <Icon name="trash" />
                </Button>
              )}
            </div>
          )}
          <span className="ml-auto inline-flex shrink-0 items-center gap-1.5">
            <time className={`text-[11px] leading-4 tabular-nums ${kit.muted}`}>
              {time}
            </time>
            {own && (
              <span
                className={`inline-flex -space-x-2 ${kit.muted}`}
                role="img"
                aria-label="Прочитано"
              >
                <Icon name="check" size={12} />
                <Icon name="check" size={12} />
              </span>
            )}
          </span>
        </footer>
      </div>
      {onDelete && (
        <div className="absolute">
          <ConfirmationDialog
            open={confirm}
            onOpenChange={setConfirm}
            title="Удалить сообщение?"
            description="Ваше сообщение и его вложения исчезнут из примера. Ответ ассистента останется."
            confirmLabel="Удалить"
            onConfirm={onDelete}
          />
        </div>
      )}
    </article>
  );
}
