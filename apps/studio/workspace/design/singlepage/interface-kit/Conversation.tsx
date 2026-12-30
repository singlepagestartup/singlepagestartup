import { useCallback, useEffect, useId, useRef, useState } from "react";
import { Button, Checkbox, Icon, kit, Specimen } from "./primitives";
import { FileList, type ILocalFile } from "./Files";

type ReplyState = "streaming" | "stopped" | "error" | "complete";

interface ITurn {
  question: string;
  files: ILocalFile[];
  answer: string;
  state: ReplyState;
}

const example: ITurn = {
  question: "У меня есть заметки проекта и вопросы клиентов. С чего начать?",
  files: [],
  state: "complete",
  answer:
    "Начните с вопросов, которые повторяются чаще всего. Найдите ответы в заметках, а всё, что осталось без ответа, соберите в список для следующей встречи.",
};

function Answer({
  text,
  state,
  onRetry,
}: {
  text: string;
  state: ReplyState;
  onRetry?: () => void;
}) {
  const [helpful, setHelpful] = useState(false);
  return (
    <div className="max-w-prose">
      <div className="mb-2 flex items-center gap-2 text-sm font-semibold">
        <span className="grid size-6 place-items-center rounded-full bg-[var(--workspace-brand-primary)] text-[var(--workspace-brand-on-primary)]">
          <Icon name="chat-circle" size={16} />
        </span>
        Ассистент
      </div>
      {state === "error" ? (
        <p
          role="alert"
          className="text-sm text-[var(--workspace-brand-danger)]"
        >
          Не удалось получить ответ. Сообщение и вложения сохранены в диалоге.
        </p>
      ) : (
        <p
          className="text-base leading-relaxed"
          aria-busy={state === "streaming"}
        >
          {text || (state === "streaming" ? "Готовлю ответ…" : null)}
          {state === "streaming" && (
            <span
              className="ml-1 inline-block h-4 w-1 bg-current motion-safe:animate-pulse"
              aria-hidden="true"
            />
          )}
        </p>
      )}
      {state === "stopped" && (
        <p className={`mt-1 text-sm ${kit.muted}`}>Ответ остановлен</p>
      )}
      {state === "complete" && (
        <Button
          variant="plain"
          className="mt-2 text-xs"
          aria-pressed={helpful}
          onClick={() => setHelpful(!helpful)}
        >
          <Icon name={helpful ? "check" : "thumbs-up"} />
          {helpful ? "Отмечено полезным" : "Полезный ответ"}
        </Button>
      )}
      {onRetry && (state === "stopped" || state === "error") && (
        <Button variant="secondary" className="mt-3" onClick={onRetry}>
          Повторить ответ
        </Button>
      )}
    </div>
  );
}

export default function Conversation() {
  const [turns, setTurns] = useState<ITurn[]>([example]);
  const [draft, setDraft] = useState("");
  const [attachments, setAttachments] = useState<ILocalFile[]>([]);
  const [attachmentErrors, setAttachmentErrors] = useState<string[]>([]);
  const [simulateFailure, setSimulateFailure] = useState(false);
  const input = useRef<HTMLTextAreaElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const history = useRef<HTMLDivElement>(null);
  const followReply = useRef(true);
  const helpId = useId();
  const last = turns[turns.length - 1];
  const streaming = last.state === "streaming";
  const updateLast = useCallback((update: Partial<ITurn>) => {
    setTurns((current) => [
      ...current.slice(0, -1),
      { ...current[current.length - 1], ...update },
    ]);
  }, []);

  useEffect(() => {
    if (!streaming) return;
    const reply = last.files.length
      ? "Вложения остались на вашем устройстве. Откройте файл в сообщении, чтобы проверить его содержимое."
      : "Запишите главную цель проекта в одном предложении. Затем выберите один вопрос, который стоит задать клиенту на ближайшей встрече.";
    const timer = window.setTimeout(() => {
      const answer = reply.slice(0, last.answer.length + 6);
      updateLast({
        answer,
        state: answer === reply ? "complete" : "streaming",
      });
    }, 75);
    return () => window.clearTimeout(timer);
  }, [streaming, last, updateLast]);

  const followLatest = useCallback(() => {
    const list = history.current;
    if (list && followReply.current) list.scrollTop = list.scrollHeight;
  }, []);
  useEffect(followLatest, [followLatest, last]);
  useEffect(() => {
    if (!history.current || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(followLatest);
    observer.observe(history.current);
    return () => observer.disconnect();
  }, [followLatest]);

  const retry = () => {
    followReply.current = true;
    updateLast({ answer: "", state: "streaming" });
    input.current?.focus();
  };

  const send = () => {
    if ((!draft.trim() && !attachments.length) || streaming) return;
    followReply.current = true;
    setTurns((current) => [
      ...current,
      {
        question: draft.trim(),
        files: attachments,
        answer: "",
        state: simulateFailure ? "error" : "streaming",
      },
    ]);
    setAttachments([]);
    setAttachmentErrors([]);
    setDraft("");
    setSimulateFailure(false);
    input.current?.focus();
  };

  const attachFiles = (selection: FileList) => {
    const accepted: ILocalFile[] = [];
    const rejected: string[] = [];
    const known = new Set(attachments.map((file) => file.id));
    for (const file of Array.from(selection)) {
      if (file.size > 10 * 1024 * 1024) {
        rejected.push(`Файл «${file.name}» больше 10 МБ.`);
        continue;
      }
      const id = `${file.name}:${file.size}:${file.lastModified}`;
      if (known.has(id)) continue;
      known.add(id);
      accepted.push({
        id,
        name: file.name,
        size: file.size,
        type: file.type,
        localFile: file,
      });
    }
    setAttachmentErrors([...new Set(rejected)]);
    setAttachments((current) => [...current, ...accepted]);
  };

  return (
    <Specimen
      id="message"
      title="Сообщения"
      description="Локальный диалог с примерами ответов. Сообщения и файлы остаются на устройстве до перезагрузки страницы."
      states={[
        "Черновик",
        "Вложения",
        "Отправлено",
        "Ответ",
        "Остановлено",
        "Ошибка",
        "Повтор",
        "Оценка",
      ]}
      usage="Сообщения пользователя выровнены вправо. Ответ ассистента читается слева, оценка расположена под ответом. Прикрепляйте файлы до 10 МБ, отправляйте с текстом или без. Пока идёт ответ, можно писать следующее сообщение. После остановки или ошибки повторяется только ответ."
      controls={
        <label
          className={`flex min-h-11 w-fit cursor-pointer items-center gap-2 text-sm ${kit.muted}`}
        >
          <Checkbox
            checked={simulateFailure}
            disabled={streaming}
            onChange={(event) => setSimulateFailure(event.target.checked)}
          />
          Сымитировать ошибку следующего ответа
        </label>
      }
      recipe="Сообщение · max-w-[85%] rounded-2xl px-4 py-3. Ответ · max-w-prose leading-relaxed. Вложения · FileList. Поле сообщения · rounded-2xl p-3."
    >
      <div className="mx-auto grid min-w-0 max-w-3xl gap-5">
        <div
          ref={history}
          role="log"
          aria-label="Переписка"
          aria-live="polite"
          aria-relevant="additions"
          className={`grid min-w-0 gap-6 p-1 ${turns.length > 1 ? "max-h-[max(20rem,52dvh)] overflow-y-auto" : ""}`}
          onScroll={(event) => {
            const node = event.currentTarget;
            followReply.current =
              node.scrollHeight - node.clientHeight - node.scrollTop < 48;
          }}
        >
          {turns.map((turn, index) => {
            return (
              <div key={index} className="grid min-w-0 gap-5">
                <div className="grid min-w-0 justify-items-end gap-2">
                  {turn.question && (
                    <p className="max-w-[85%] whitespace-pre-wrap rounded-2xl rounded-br-md bg-[var(--workspace-brand-background)] px-4 py-3 text-[15px] leading-6 [overflow-wrap:anywhere]">
                      <span className="sr-only">Вы. </span>
                      {turn.question}
                    </p>
                  )}
                  {turn.files.length > 0 && (
                    <div className="w-full min-w-0 max-w-md">
                      <FileList
                        files={turn.files}
                        label="Вложения отправленного сообщения"
                      />
                    </div>
                  )}
                </div>
                <Answer
                  state={turn.state}
                  text={turn.answer}
                  onRetry={turn === last ? retry : undefined}
                />
              </div>
            );
          })}
        </div>

        <form
          data-specimen="composer"
          aria-label="Поле сообщения"
          className="grid min-w-0 gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            send();
          }}
        >
          <div className="grid min-w-0 gap-2 rounded-2xl border border-[var(--workspace-brand-line)] bg-[var(--workspace-brand-surface)] p-3 shadow-sm has-[textarea:focus-visible]:outline-2 has-[textarea:focus-visible]:outline-offset-2 has-[textarea:focus-visible]:outline-[var(--workspace-brand-focus)]">
            <textarea
              ref={input}
              aria-label="Ваше сообщение"
              aria-describedby={helpId}
              rows={2}
              maxLength={2000}
              value={draft}
              placeholder="Введите сообщение…"
              className="field-sizing-content max-h-40 min-h-14 w-full min-w-0 resize-none bg-transparent px-1 py-1 text-base leading-6 outline-none placeholder:text-[var(--workspace-brand-muted)]"
              onChange={(event) => setDraft(event.target.value)}
              onKeyDown={(event) => {
                if (
                  event.key === "Enter" &&
                  !event.shiftKey &&
                  !event.nativeEvent.isComposing
                ) {
                  event.preventDefault();
                  send();
                }
              }}
            />
            {attachments.length > 0 && (
              <FileList
                files={attachments}
                label="Файлы черновика"
                onRemove={(id) =>
                  setAttachments((current) =>
                    current.filter((file) => file.id !== id),
                  )
                }
              />
            )}
            {attachmentErrors.length > 0 && (
              <div
                role="alert"
                className="text-sm text-[var(--workspace-brand-danger)] [overflow-wrap:anywhere]"
              >
                {attachmentErrors.map((error) => (
                  <p key={error}>{error}</p>
                ))}
              </div>
            )}
            <div className="flex items-center justify-between gap-2">
              <input
                ref={fileInput}
                type="file"
                multiple
                className="hidden"
                aria-label="Прикрепить файлы к сообщению"
                onChange={(event) => {
                  if (event.target.files) attachFiles(event.target.files);
                  event.target.value = "";
                }}
              />
              <Button
                variant="quiet"
                className="-ml-2 px-2 font-medium"
                aria-label="Прикрепить файлы"
                title="До 10 МБ на файл"
                onClick={() => fileInput.current?.click()}
              >
                <Icon name="paperclip" />
                Прикрепить
              </Button>
              {streaming ? (
                <Button
                  variant="secondary"
                  aria-label="Остановить ответ"
                  title="Остановить ответ"
                  className="size-11 shrink-0 rounded-full p-0"
                  onClick={() => {
                    updateLast({ state: "stopped" });
                    input.current?.focus();
                  }}
                >
                  <span
                    className="size-3 rounded-sm bg-current"
                    aria-hidden="true"
                  />
                </Button>
              ) : (
                <Button
                  type="submit"
                  className="size-11 shrink-0 rounded-full p-0 disabled:bg-[var(--workspace-brand-background)] disabled:text-[var(--workspace-brand-muted)] disabled:opacity-100 [&>svg]:size-5"
                  aria-label="Отправить сообщение"
                  title="Отправить сообщение"
                  disabled={!draft.trim() && !attachments.length}
                >
                  <Icon name="arrow-right" className="-rotate-90" />
                </Button>
              )}
            </div>
          </div>
          <div
            id={helpId}
            className={`flex flex-wrap justify-between gap-x-3 gap-y-1 px-1 text-xs ${kit.muted}`}
          >
            <span className="hidden sm:inline">
              Enter — отправить · Shift+Enter — новая строка
            </span>
            <span className="tabular-nums">
              {draft.length ? `${draft.length} / 2000` : "До 10 МБ на файл"}
            </span>
          </div>
          <p role="status" className="sr-only">
            {streaming
              ? "Ассистент отвечает"
              : last.state === "complete"
                ? "Ответ готов"
                : "Ответ прерван"}
          </p>
        </form>
      </div>
    </Specimen>
  );
}
