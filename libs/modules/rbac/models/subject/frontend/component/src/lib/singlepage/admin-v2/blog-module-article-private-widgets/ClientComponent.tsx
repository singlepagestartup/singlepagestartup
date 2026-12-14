"use client";

import { memo, useCallback, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { Button } from "@sps/shared-ui-shadcn";
import { Component as Role } from "@sps/rbac/models/role/frontend/component";
import { api } from "@sps/rbac/models/subject/sdk/client";
import type {
  IArticlePrivateWidgetPlacement,
  IArticlePrivateWidgetSettings,
} from "@sps/rbac/models/subject/sdk/model";
import { labels } from "./labels";
import { PrivateWidgetEditor } from "./PrivateWidgetEditor";

interface IProps {
  language: string;
  articleId: string;
  data: IArticlePrivateWidgetSettings;
}

interface IEditorProps {
  articleId: string;
  language: string;
  roleId: string;
  entry?: IArticlePrivateWidgetPlacement;
  orderIndex: number;
  close: () => void;
}

function Editor({
  articleId,
  language,
  roleId,
  entry,
  orderIndex,
  close,
}: IEditorProps) {
  const text = labels(language);
  return (
    <PrivateWidgetEditor
      language={language}
      content={entry?.widget}
      orderIndex={entry?.placement.orderIndex ?? orderIndex}
      legend={entry ? text.edit : text.add}
      saveLabel={entry ? text.save : text.create}
      saveDisabled={!entry && !roleId}
      close={close}
      onSave={async (content, orderIndex) => {
        await api.changeBlogArticlePrivateWidgets({
          articleId,
          data: entry
            ? {
                action: "update",
                placementId: entry.placement.id,
                ...content,
                orderIndex,
              }
            : { action: "create", roleId, ...content, orderIndex },
        });
        close();
      }}
    />
  );
}

interface IBlockRowProps {
  entry: IArticlePrivateWidgetPlacement;
  language: string;
  edit: (id: string) => void;
  editing: boolean;
}
const BlockRow = memo(function BlockRow({
  entry,
  language,
  edit,
  editing,
}: IBlockRowProps) {
  const title = entry.widget.title;
  return (
    <li className="flex flex-wrap items-center justify-between gap-2 rounded-md border p-3">
      <span className="break-words">
        {entry.placement.orderIndex} ·{" "}
        {title?.[language] ||
          title?.en ||
          title?.ru ||
          labels(language).untitled}
      </span>
      <Button
        type="button"
        size="sm"
        variant="outline"
        disabled={editing}
        onClick={() => edit(entry.placement.id)}
      >
        {labels(language).edit}
      </Button>
    </li>
  );
});

export function ClientComponent({ language, articleId, data }: IProps) {
  const text = labels(language);
  const form = useForm({ defaultValues: { roleId: "" } });
  const roleId = useWatch({ control: form.control, name: "roleId" });
  const [editing, setEditing] = useState<string | null>(null);
  const [roleStatus, setRoleStatus] = useState<
    Record<string, "pending" | "error" | undefined>
  >({});
  const selected = data.widgets.find((item) => item.placement.id === editing);
  const nextOrder =
    Math.max(-1, ...data.widgets.map((item) => item.placement.orderIndex)) + 1;
  const close = useCallback(() => setEditing(null), []);
  async function change(action: "grant" | "revoke", id: string) {
    setRoleStatus((prev) => ({ ...prev, [id]: "pending" }));
    try {
      await api.changeBlogArticlePrivateWidgets({
        articleId,
        data: { action, roleId: id },
      });
      setRoleStatus((prev) => ({ ...prev, [id]: undefined }));
    } catch {
      setRoleStatus((prev) => ({ ...prev, [id]: "error" }));
    }
  }
  return (
    <div className="space-y-4">
      <fieldset className="space-y-2">
        <legend className="text-sm font-medium">{text.role}</legend>
        <Role
          variant="admin-v2-select-input"
          formFieldName="roleId"
          renderField="title"
          form={form}
          isServer={false}
          language={language}
        />
        <p className="text-sm text-muted-foreground">{text.roleHelp}</p>
        {data.widgets.length > 0 ? (
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={
              !roleId ||
              data.roles.some((role) => role.id === roleId) ||
              roleStatus[roleId] === "pending"
            }
            onClick={() => change("grant", roleId)}
          >
            {text.grant}
          </Button>
        ) : null}
      </fieldset>
      {data.roles.length ? (
        <ul className="space-y-2">
          {data.roles.map((role) => (
            <li
              key={role.id}
              className="flex flex-wrap items-center justify-between gap-2"
            >
              <span>{role.title}</span>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                disabled={roleStatus[role.id] === "pending"}
                aria-label={`${text.revoke} — ${role.title}`}
                onClick={() => change("revoke", role.id)}
              >
                {text.revoke}
              </Button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-muted-foreground">{text.noRoles}</p>
      )}
      {Object.values(roleStatus).includes("error") ? (
        <p role="alert">{text.failed}</p>
      ) : null}
      {data.widgets.length ? (
        <ol className="space-y-2">
          {data.widgets.map((entry) => (
            <BlockRow
              key={entry.placement.id}
              entry={entry}
              language={language}
              editing={editing !== null}
              edit={setEditing}
            />
          ))}
        </ol>
      ) : (
        <p className="text-sm text-muted-foreground">{text.empty}</p>
      )}
      {editing === null ? (
        <Button type="button" onClick={() => setEditing("new")}>
          {text.add}
        </Button>
      ) : selected || editing === "new" ? (
        <Editor
          key={editing}
          entry={selected}
          articleId={articleId}
          roleId={roleId}
          language={language}
          orderIndex={nextOrder}
          close={close}
        />
      ) : (
        <div>
          <p role="alert">{text.removed}</p>
          <Button type="button" onClick={close}>
            {text.cancel}
          </Button>
        </div>
      )}
    </div>
  );
}
