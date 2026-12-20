"use client";

import { Suspense } from "react";
import {
  EditorContext,
  EditorUnavailable,
} from "@sps/shared-frontend-components/singlepage/admin-v2/form/editor";
import type { IEditorActions } from "@sps/shared-frontend-components/singlepage/admin-v2/visual-editor/interface";
import { matchesPlacement } from "../../admin-v2/relations/views";
import { relationCatalog } from "../../admin-v2/relations/catalog";
import { AdminRelationsProvider } from "../../admin-v2/relations/ClientComponent";
import type { editorForm } from "../../admin-v2/relations/editor";

interface IProps extends IEditorActions {
  form: NonNullable<ReturnType<typeof editorForm>>;
  writing: boolean;
  onPending: (pending: boolean) => void;
}

export function Component({
  record,
  language,
  form,
  writing,
  onPending,
  onSaved,
  onDeleted,
}: IProps) {
  const { module, name, id, kind } = record;
  const scope = { module, name, id, language };
  const source =
    kind === "relation" &&
    relationCatalog.find(
      (entry) =>
        entry.kind === kind && entry.module === module && entry.name === name,
    );
  const content =
    form.kind === "model" ? (
      <form.Model id={id} language={language} />
    ) : (
      source && form.renderForm({ scope, data: { id } })
    );
  return (
    <AdminRelationsProvider>
      <EditorContext.Provider
        value={{
          ...scope,
          kind,
          consequence: form.consequence[language === "ru" ? "ru" : "en"],
          onSaved,
          onPending,
          onDeleted,
          canEdit:
            form.kind === "relation"
              ? (row) =>
                  !!source &&
                  // A new endpoint can reach the cache before our PATCH
                  // resolves and Host refreshes the old page markup.
                  (writing || matchesPlacement(source, record.node, row)) &&
                  (form.canEdit?.(row) ?? true)
              : undefined,
        }}
      >
        <Suspense fallback={null}>
          {content || <EditorUnavailable language={language} />}
        </Suspense>
      </EditorContext.Provider>
    </AdminRelationsProvider>
  );
}
