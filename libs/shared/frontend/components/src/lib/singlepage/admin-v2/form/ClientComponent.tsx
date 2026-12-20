"use client";

import { cn } from "@sps/shared-frontend-client-utils";
import { Button, Form } from "@sps/shared-ui-shadcn";
import { PublicReadCheckbox } from "@sps/shared-frontend-components/singlepage/admin/form/PublicReadCheckbox";
import { FormRelations } from "./relations";
import { Save } from "lucide-react";
import { IComponentProps, IComponentPropsExtended } from "./interface";
import { useContext, useLayoutEffect } from "react";
import { EditorActionsContext, EditorUnavailable } from "./editor";
import { AdminFormUpdateContext } from "@sps/shared-frontend-client-hooks";

function formatLabel(value?: string) {
  return String(value || "")
    .split("-")
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

export function Component<M extends { id: string }, V>(
  props: IComponentPropsExtended<M, V, IComponentProps<M, V>>,
) {
  const editor = useContext(EditorActionsContext);
  const saving = props.status === "pending";
  const busy = saving || !!editor?.deleting;
  const onPending = editor?.target.onPending;
  useLayoutEffect(() => {
    if (!busy || !onPending) return;
    onPending(true);
    return () => onPending(false);
  }, [onPending, busy]);
  if (
    editor &&
    (props.id !== editor.target.id ||
      props.module !== editor.target.module ||
      props.name !== editor.target.name ||
      (props.type ?? "model") !== editor.target.kind)
  ) {
    return <EditorUnavailable language={editor.target.language} />;
  }
  const saveError = !saving && editor?.saveError;
  const title =
    props.title ??
    (props.id
      ? `Update ${formatLabel(props.name)}`
      : `Create ${formatLabel(props.name)}`);

  const body =
    props.module && props.name && (props.id || props.formSections?.length) ? (
      <FormRelations
        key={props.id ?? "create"}
        module={props.module}
        name={props.name}
        id={props.id ?? ""}
        language={props.language}
        sections={props.relationSections}
        standaloneSections={props.standaloneRelationSections}
        formSections={props.formSections}
      >
        {props.children}
      </FormRelations>
    ) : (
      props.children
    );

  const content = (
    <div
      data-module={props.module}
      data-id={props.id || props.data?.id || undefined}
      data-variant={props.variant}
      className={cn(
        "flex h-full min-h-0 w-full flex-col bg-slate-50",
        props.className,
      )}
      {...(props.type === "relation"
        ? {
            "data-relation": props.name,
          }
        : {
            "data-model": props.name,
          })}
    >
      <header className="border-b border-border bg-white px-6 pb-4 pt-6">
        <h2 className="text-3xl font-bold tracking-tight">{title}</h2>
        {props.id ? (
          <p className="mt-2 font-mono text-xs text-muted-foreground">
            {props.id}
          </p>
        ) : null}
      </header>

      {props.form ? (
        <Form {...props.form}>
          <div className="flex min-h-0 flex-1 flex-col">
            <div className="flex-1 overflow-y-auto px-6 py-6">{body}</div>

            <footer className="flex flex-col items-stretch justify-end gap-4 border-t border-border bg-white p-6 sm:flex-row sm:items-center">
              {saveError ? (
                <p
                  role="alert"
                  className="min-w-0 flex-1 break-words text-sm text-destructive"
                >
                  {saveError}
                </p>
              ) : (
                props.footerStatus
              )}
              {props.onSubmit ? (
                <PublicReadCheckbox
                  language={props.language}
                  id={props.id ?? props.data?.id}
                  disabled={props.status === "pending"}
                />
              ) : null}
              {props.onSubmit && editor?.deleteAction(saving)}
              <Button
                type="button"
                variant="primary"
                onClick={
                  props.onSubmit
                    ? props.form.handleSubmit(props.onSubmit)
                    : undefined
                }
                disabled={saving || editor?.deleting}
                className={cn(
                  "sm:w-auto",
                  props.status === "success" && !saveError
                    ? "bg-green-500 hover:bg-green-500/90"
                    : props.status === "error" || saveError
                      ? "bg-red-500 hover:bg-red-500/90"
                      : "",
                )}
              >
                <Save className="mr-2 h-4 w-4" />
                {props.status === "pending"
                  ? (props.pendingLabel ?? "Saving...")
                  : (props.saveLabel ?? (props.id ? "Save Changes" : "Create"))}
              </Button>
            </footer>
          </div>
        </Form>
      ) : (
        <div className="flex-1 overflow-y-auto px-6 py-6">{body}</div>
      )}
    </div>
  );
  // Nested forms, including portals, belong to their own record.
  return editor ? (
    <AdminFormUpdateContext.Provider value={null}>
      <EditorActionsContext.Provider value={null}>
        {content}
      </EditorActionsContext.Provider>
    </AdminFormUpdateContext.Provider>
  ) : (
    content
  );
}
