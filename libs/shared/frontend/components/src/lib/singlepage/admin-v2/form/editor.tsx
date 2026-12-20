"use client";

import { createContext, useState, type ReactNode } from "react";
import { AdminFormUpdateContext } from "@sps/shared-frontend-client-hooks";
import type { factory } from "@sps/shared-frontend-client-api";
import { UUID_VALUE_REGEX } from "@sps/shared-utils";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
  Button,
} from "@sps/shared-ui-shadcn";
import { Trash2 } from "lucide-react";
import type { IRelationScope } from "./relations";

export interface IEditor extends IRelationScope {
  kind: "model" | "relation";
  consequence: string;
  canEdit?: (row: { id: string }) => boolean;
  onPending?: (pending: boolean) => void;
  onSaved: () => void;
  onDeleted: () => void;
}

interface IEditorActions {
  target: IEditor;
  saveError?: string;
  deleting: boolean;
  deleteAction: (saving: boolean) => ReactNode;
}

export const EditorContext = createContext<IEditor | null>(null);
export const EditorActionsContext = createContext<IEditorActions | null>(null);

export function matchesEditorRecord(editor: IEditor, id?: string) {
  return UUID_VALUE_REGEX.test(editor.id) && id === editor.id;
}

export function canEditEditorRecord<M extends { id: string }>(
  editor: IEditor,
  data: M | undefined,
  error: unknown,
): data is M {
  const status =
    error && typeof error === "object" && "status" in error
      ? Number(error.status)
      : undefined;
  return (
    !!data &&
    matchesEditorRecord(editor, data.id) &&
    ![401, 403, 404].includes(status ?? 0) &&
    (editor.canEdit?.(data) ?? true)
  );
}

export function EditorUnavailable({ language }: { language: string }) {
  return (
    <p role="alert" className="p-6 text-destructive">
      {language === "ru"
        ? "Запись недоступна для редактирования."
        : "This record isn’t available for editing."}
    </p>
  );
}

export function EditorProvider<M extends { id: string }>({
  target,
  useDelete,
  children,
}: {
  target: IEditor;
  useDelete: ReturnType<typeof factory<M>>["delete"];
  children: ReactNode;
}) {
  const [saveError, setSaveError] = useState<string>();
  const [deleteError, setDeleteError] = useState<string>();
  const [deleting, setDeleting] = useState(false);
  const { mutate } = useDelete();
  const ru = target.language === "ru";
  const remove = ru ? "Удалить" : "Delete";
  const kind =
    target.kind === "model"
      ? ru
        ? "модель"
        : "model"
      : ru
        ? "связь"
        : "relation";

  const unexpectedRecord = ru
    ? "API вернул другую запись. Обновите страницу перед повторной правкой."
    : "The API returned a different record. Refresh the page before editing again.";

  function confirmDelete() {
    if (deleting) return;
    setDeleting(true);
    setDeleteError(undefined);
    mutate(
      { id: target.id },
      {
        onSuccess: (record) => {
          if (record?.id && record.id !== target.id)
            setDeleteError(unexpectedRecord);
          else target.onDeleted();
        },
        onError: (error) => setDeleteError(error.message),
        onSettled: () => setDeleting(false),
      },
    );
  }

  const actions: IEditorActions = {
    target,
    saveError,
    deleting,
    deleteAction: (saving) => (
      <AlertDialog>
        <AlertDialogTrigger asChild>
          <Button
            type="button"
            variant="outline"
            className="gap-2 text-destructive sm:w-auto"
            disabled={saving || deleting}
            onClick={() => setDeleteError(undefined)}
          >
            <Trash2 className="h-4 w-4" />
            {remove}
          </Button>
        </AlertDialogTrigger>
        <AlertDialogContent
          className="max-h-dvh overflow-y-auto"
          onEscapeKeyDown={(event) => {
            if (deleting) event.preventDefault();
          }}
        >
          <AlertDialogHeader className="min-w-0">
            <AlertDialogTitle className="break-words">
              {remove} {kind} {target.module} / {target.name}?
            </AlertDialogTitle>
            <AlertDialogDescription>
              <span className="mb-3 block break-all font-mono">
                {target.id}
              </span>
              {target.consequence}
            </AlertDialogDescription>
          </AlertDialogHeader>
          {deleteError && (
            <p role="alert" className="break-words text-sm text-destructive">
              {deleteError}
            </p>
          )}
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleting}>
              {ru ? "Отмена" : "Cancel"}
            </AlertDialogCancel>
            <Button
              type="button"
              variant="destructive"
              className="sm:w-auto"
              disabled={saving || deleting}
              onClick={confirmDelete}
            >
              {deleting ? (ru ? "Удаление…" : "Deleting…") : remove}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    ),
  };

  return (
    <EditorContext.Provider value={null}>
      <AdminFormUpdateContext.Provider
        value={{
          id: target.id,
          onSuccess: (record) => {
            if (record?.id && record.id !== target.id)
              setSaveError(unexpectedRecord);
            else target.onSaved();
          },
          onError: (error) => setSaveError(error.message),
        }}
      >
        <EditorActionsContext.Provider value={actions}>
          {children}
        </EditorActionsContext.Provider>
      </AdminFormUpdateContext.Provider>
    </EditorContext.Provider>
  );
}
