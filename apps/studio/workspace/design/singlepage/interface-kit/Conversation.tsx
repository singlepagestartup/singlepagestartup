import { useCallback, useEffect, useId, useRef, useState } from "react";
import { Button, Checkbox, Icon, Keycap, kit, Specimen } from "./primitives";
import { DraftAttachments, FileDropZone, type ILocalFile } from "./Files";
import { reorderFile } from "./Files/utils";
import { ChatMessage, messageTime } from "./ChatMessage";
import { automatic, ChatModel, modelSummary } from "./ChatModel";

type ReplyState = "streaming" | "stopped" | "error" | "complete";

interface ITurn {
  question: string;
  sentAt: string;
  repliedAt: string;
  model: string;
  files: ILocalFile[];
  answer: string;
  state: ReplyState;
}

const example: ITurn = {
  question: "У меня есть заметки проекта и вопросы клиентов. С чего начать?",
  sentAt: "10:24",
  repliedAt: "10:25",
  model: "",
  files: [],
  state: "complete",
  answer:
    "Начните с вопросов, которые повторяются чаще всего. Найдите ответы в заметках, а всё, что осталось без ответа, соберите в список для следующей встречи.",
};

export default function Conversation() {
  const [turns, setTurns] = useState<ITurn[]>([example]);
  const [model, setModel] = useState(automatic);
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
    updateLast({ answer: "", state: "streaming", repliedAt: messageTime() });
    input.current?.focus();
  };

  const send = () => {
    if ((!draft.trim() && !attachments.length) || streaming) return;
    followReply.current = true;
    setTurns((current) => [
      ...current,
      {
        question: draft.trim(),
        sentAt: messageTime(),
        repliedAt: messageTime(),
        model: modelSummary(model),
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

  const attachFiles = (selection: FileList | File[]) => {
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
      description="Выберите модель, добавьте файлы и отправьте сообщение. Ответы в примере подготовлены заранее. Текст и вложения остаются в этой вкладке."
      states={[
        "Черновик",
        "Вложения",
        "Отправлено",
        "Ответ",
        "Остановлено",
        "Ошибка",
        "Повтор",
        "Поиск модели",
        "Избранное",
        "Копирование",
        "Правка",
        "Удаление",
      ]}
      usage="Реплики собеседника и ваши сообщения отличаются стороной, цветом и формой угла. Вложения можно перетащить в поле, вставить из буфера или выбрать на устройстве. После отправки файлы остаются в сообщении. Выбор модели относится к следующему ответу."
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
      recipe="Сообщение · rounded-2xl border px-3 py-1.5. Вложения · DraftAttachments и FileList. Поле · rounded-2xl p-3. Модель · ModelPicker."
    >
      <div className="@container/chat -mx-5 grid min-w-0 max-w-3xl overflow-hidden border-y border-[var(--workspace-brand-line)] sm:mx-auto sm:rounded-2xl sm:border">
        <div
          ref={history}
          role="log"
          aria-label="Переписка"
          aria-live="polite"
          aria-relevant="additions"
          className={`@container/timeline flex min-w-0 flex-col gap-2.5 bg-[var(--workspace-brand-background)] p-2.5 @[30rem]/chat:p-4 ${turns.length > 1 ? "max-h-[max(20rem,52dvh)] overflow-y-auto" : ""}`}
          onScroll={(event) => {
            const node = event.currentTarget;
            followReply.current =
              node.scrollHeight - node.clientHeight - node.scrollTop < 48;
          }}
        >
          {turns.map((turn, index) => (
            <div key={index} className="contents">
              {turn.question || turn.files.length > 0 ? (
                <ChatMessage
                  own
                  time={turn.sentAt}
                  text={turn.question}
                  files={turn.files}
                  onEdit={(question) =>
                    setTurns((rows) =>
                      rows.map((row, i) =>
                        i === index ? { ...row, question } : row,
                      ),
                    )
                  }
                  onDelete={() => {
                    setTurns((rows) =>
                      rows.map((row, i) =>
                        i === index ? { ...row, question: "", files: [] } : row,
                      ),
                    );
                    requestAnimationFrame(() => input.current?.focus());
                  }}
                />
              ) : null}
              <ChatMessage
                time={turn.repliedAt}
                model={turn.model}
                text={turn.answer}
                busy={turn.state === "streaming"}
              >
                {turn.state === "error" && (
                  <p
                    role="alert"
                    className="text-sm text-[var(--workspace-brand-danger)]"
                  >
                    Не удалось получить ответ. Сообщение и вложения сохранены в
                    диалоге.
                  </p>
                )}
                {turn.state === "stopped" && (
                  <p className={`text-sm ${kit.muted}`}>Ответ остановлен</p>
                )}
                {turn === last &&
                  (turn.state === "stopped" || turn.state === "error") && (
                    <Button
                      variant="secondary"
                      className="w-fit px-3"
                      onClick={retry}
                    >
                      Повторить ответ
                    </Button>
                  )}
              </ChatMessage>
            </div>
          ))}
        </div>

        <form
          data-specimen="composer"
          aria-label="Поле сообщения"
          className="grid min-w-0 gap-2 border-t border-[var(--workspace-brand-line)] p-2.5 @[30rem]/chat:p-4"
          onSubmit={(event) => {
            event.preventDefault();
            send();
          }}
        >
          <FileDropZone onFiles={attachFiles}>
            <div className="grid min-w-0 grid-cols-1 rounded-2xl border border-[var(--workspace-brand-line)] bg-[var(--workspace-brand-surface)] p-3 has-[textarea:focus-visible]:outline-2 has-[textarea:focus-visible]:outline-offset-2 has-[textarea:focus-visible]:outline-[var(--workspace-brand-focus)]">
              {!!attachments.length && (
                <DraftAttachments
                  files={attachments}
                  onRemove={(id) =>
                    setAttachments((files) =>
                      files.filter((file) => file.id !== id),
                    )
                  }
                  onReorder={(id, target, position) =>
                    setAttachments((files) =>
                      reorderFile(files, id, target, position),
                    )
                  }
                />
              )}
              <textarea
                ref={input}
                aria-label="Ваше сообщение"
                aria-describedby={helpId}
                rows={2}
                maxLength={2000}
                value={draft}
                placeholder="Введите сообщение…"
                className="field-sizing-content max-h-[min(50dvh,480px)] min-h-12 w-full min-w-0 resize-y rounded-lg bg-transparent text-base leading-6 outline-none placeholder:text-[var(--workspace-brand-muted)]"
                onPaste={(event) => {
                  if (!event.clipboardData.files.length) return;
                  event.preventDefault();
                  attachFiles(event.clipboardData.files);
                }}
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
              <div className="mt-3 flex min-w-0 items-end justify-between gap-1 @[28rem]/chat:gap-2">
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
                  variant="icon"
                  className="size-10 rounded-lg text-xs font-semibold @[34rem]/chat:w-auto @[34rem]/chat:px-2"
                  aria-label="Прикрепить файлы"
                  title="Прикрепить файлы до 10 МБ"
                  onClick={() => fileInput.current?.click()}
                >
                  <Icon name="paperclip" className="size-4" />
                  <span className="hidden @[34rem]/chat:inline">
                    Прикрепить файлы
                  </span>
                </Button>
                <div className="ml-auto flex min-w-0 items-end justify-end gap-1 @[28rem]/chat:gap-2">
                  <ChatModel value={model} onChange={setModel} />
                  {streaming ? (
                    <Button
                      variant="secondary"
                      aria-label="Остановить ответ"
                      className="min-h-10 shrink-0 px-3 @[28rem]/chat:px-4"
                      onClick={() => {
                        updateLast({ state: "stopped" });
                        input.current?.focus();
                      }}
                    >
                      <span
                        className="size-3 rounded-sm bg-current"
                        aria-hidden="true"
                      />
                      <span className="hidden @[28rem]/chat:inline">
                        Остановить
                      </span>
                    </Button>
                  ) : (
                    <Button
                      type="submit"
                      className="min-h-10 shrink-0 px-3 @[28rem]/chat:px-4"
                      aria-label="Отправить сообщение"
                      disabled={!draft.trim() && !attachments.length}
                    >
                      <Icon name="paper-plane-tilt" size={16} />
                      <span className="hidden @[28rem]/chat:inline">
                        Отправить
                      </span>
                    </Button>
                  )}
                </div>
              </div>
            </div>
          </FileDropZone>
          <div
            id={helpId}
            className={`flex flex-wrap items-center gap-x-4 gap-y-2 px-1 text-xs ${kit.muted}`}
          >
            <span className="hidden items-center gap-1.5 @[32rem]/chat:inline-flex">
              <Keycap>Enter</Keycap> отправить
            </span>
            <span className="hidden items-center gap-1.5 @[32rem]/chat:inline-flex">
              <Keycap>Shift</Keycap> + <Keycap>Enter</Keycap> новая строка
            </span>
            <span className="ms-auto tabular-nums">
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
