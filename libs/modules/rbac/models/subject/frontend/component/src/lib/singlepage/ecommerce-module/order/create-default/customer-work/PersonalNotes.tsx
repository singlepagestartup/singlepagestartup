"use client";

import { useRef, useState } from "react";
import type { FormEvent } from "react";
import { api } from "@sps/rbac/models/subject/sdk/client";
import type {
  ICustomerWorkMemory,
  ICustomerWorkScope,
} from "@sps/rbac/models/subject/sdk/model";
import { Button } from "@sps/shared-ui-shadcn";

type TChange =
  | { operation: "remember"; sourceId?: string; text: string }
  | { operation: "forget"; sourceId: string };

interface IProps {
  subjectId: string;
  work: ICustomerWorkScope;
  memory: ICustomerWorkMemory;
  language: string;
}

export function PersonalNotes({ subjectId, work, memory, language }: IProps) {
  const ru = language === "ru";
  const remember = api.rememberCustomerWork();
  const update = api.updateCustomerWorkNote();
  const forget = api.forgetCustomerWork();
  const isPending = remember.isPending || update.isPending || forget.isPending;
  const [editing, setEditing] = useState<string>();
  const [text, setText] = useState("");
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const previous = useRef<{ signature: string; key: string }>(undefined);

  async function change(data: TChange) {
    if (isPending) {
      return;
    }
    const signature = JSON.stringify(data);
    if (previous.current?.signature !== signature) {
      previous.current = { signature, key: crypto.randomUUID() };
    }
    setError("");
    setStatus("");
    try {
      const scope = {
        storeId: work.storeId,
        taskId: work.taskId,
        operationKey: previous.current.key,
      };
      if (data.operation === "forget") {
        await forget.mutateAsync({
          id: subjectId,
          data: { ...scope, sourceId: data.sourceId },
        });
      } else if (data.sourceId) {
        await update.mutateAsync({
          id: subjectId,
          data: { ...scope, sourceId: data.sourceId, text: data.text },
        });
      } else {
        await remember.mutateAsync({
          id: subjectId,
          data: { ...scope, text: data.text },
        });
      }
      previous.current = undefined;
      setEditing(undefined);
      setText("");
      setStatus(ru ? "Сохранено." : "Saved.");
    } catch {
      setError(
        ru
          ? "Не удалось сохранить изменение."
          : "The change could not be saved.",
      );
    }
  }

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const value = text.trim();
    if (value) {
      void change({ operation: "remember", sourceId: editing, text: value });
    }
  }

  return (
    <details className="border-t border-border px-4 sm:px-5">
      <summary className="flex min-h-11 cursor-pointer items-center text-sm font-medium">
        {ru
          ? "Личные заметки для ассистента"
          : "Personal notes for the assistant"}
      </summary>
      <div className="space-y-3 pb-4">
        <ul className="space-y-2">
          {memory.notes.map(({ id, text }) => (
            <li key={id} className="rounded-lg border border-border p-3">
              <p className="whitespace-pre-wrap break-words text-sm">{text}</p>
              <div className="mt-2 flex flex-wrap gap-2">
                <Button
                  type="button"
                  variant="outline"
                  className="min-h-11"
                  disabled={isPending}
                  onClick={() => {
                    setEditing(id);
                    setText(text);
                  }}
                >
                  {ru ? "Изменить" : "Edit"}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  className="min-h-11"
                  disabled={isPending}
                  onClick={() =>
                    void change({ operation: "forget", sourceId: id })
                  }
                >
                  {ru ? "Удалить" : "Delete"}
                </Button>
              </div>
            </li>
          ))}
        </ul>
        <form onSubmit={save} className="space-y-2">
          <label className="block text-sm font-medium">
            {editing
              ? ru
                ? "Изменить заметку"
                : "Edit note"
              : ru
                ? "Что запомнить"
                : "What to remember"}
            <textarea
              value={text}
              rows={2}
              maxLength={2000}
              required
              onChange={(event) => setText(event.currentTarget.value)}
              className="mt-1 block w-full rounded-lg border border-input bg-background px-3 py-2"
            />
          </label>
          <Button
            type="submit"
            variant="outline"
            className="min-h-11"
            disabled={!text.trim() || isPending}
          >
            {ru ? "Сохранить заметку" : "Save note"}
          </Button>
        </form>
        {status && (
          <p role="status" className="text-sm">
            {status}
          </p>
        )}
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
      </div>
    </details>
  );
}
