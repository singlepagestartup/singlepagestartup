"use client";

import { lazy, Suspense, useState, useEffect, useTransition } from "react";
import { RecordSheet } from "@sps/shared-frontend-components/singlepage/admin-v2/form/RecordSheet";
import { toast } from "sonner";
import { useRouter } from "next/navigation";
import type { IEditorRecord } from "@sps/shared-frontend-client-utils";
import { VisualEditor } from "@sps/shared-frontend-components/singlepage/admin-v2/visual-editor";
import { editorForm } from "../../admin-v2/relations/editor";

const EditorForm = lazy(() =>
  import("./EditorForm").then(({ Component }) => ({ default: Component })),
);

interface IProps {
  language: string;
  onExit: () => void;
}

export function Component({ language, onExit }: IProps) {
  const router = useRouter();
  const root = document.querySelector<HTMLElement>("[data-sps-page]");
  const [writing, setWriting] = useState(false);
  const [pending, startRefresh] = useTransition();
  const [removed, setRemoved] = useState<IEditorRecord>();
  const ru = language === "ru";

  // The committed mutation can reach the browser before Host receives the cache tags.
  // Retry only the read, once, if the deleted record still appears after the render.
  useEffect(() => {
    if (!removed || pending || !root) return;
    const { id, kind, name, module } = removed;
    const stale = Array.from(
      root.querySelectorAll<HTMLElement>(`[data-id="${id}"]`),
    ).some((el) => el.dataset.module === module && el.dataset[kind] === name);
    if (!stale) {
      setRemoved(undefined);
      return;
    }
    const timer = window.setTimeout(() => {
      setRemoved(undefined);
      startRefresh(() => router.refresh());
    }, 1000);
    return () => window.clearTimeout(timer);
  }, [removed, root, router, pending]);

  function refresh(deleted?: IEditorRecord) {
    setWriting(false);
    setRemoved(deleted);
    startRefresh(() => router.refresh());
    toast.success(
      deleted
        ? ru
          ? "Запись удалена"
          : "Record deleted"
        : ru
          ? "Изменения сохранены"
          : "Changes saved",
      {
        action: {
          label: ru ? "Обновить страницу" : "Refresh page",
          onClick: () => router.refresh(),
        },
        position: "top-center",
        duration: 9000,
      },
    );
  }

  if (!root) return null;
  return (
    <VisualEditor
      root={root}
      language={language}
      onExit={onExit}
      onRefresh={refresh}
      supports={(record) => !!editorForm(record)}
      renderForm={(props) => {
        const form = editorForm(props.record);
        if (!form) return null;
        return (
          <RecordSheet
            title={props.record.module + " / " + props.record.name}
            description={props.record.id}
            onClose={() => {
              if (!writing) props.onClose();
            }}
          >
            <Suspense
              fallback={
                <div role="status" className="p-6">
                  {language === "ru" ? "Открываем форму…" : "Opening form…"}
                </div>
              }
            >
              <EditorForm
                {...props}
                writing={writing}
                onPending={setWriting}
                form={form}
              />
            </Suspense>
          </RecordSheet>
        );
      }}
    />
  );
}
