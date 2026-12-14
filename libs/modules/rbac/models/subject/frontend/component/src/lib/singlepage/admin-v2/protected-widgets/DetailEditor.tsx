"use client";

import { useState } from "react";
import { Button } from "@sps/shared-ui-shadcn";
import { api } from "@sps/rbac/models/subject/sdk/client";
import {
  PrivateWidgetEditor,
  type IPrivateWidgetContent,
} from "../blog-module-article-private-widgets/PrivateWidgetEditor";
import { labels as editorLabels } from "../blog-module-article-private-widgets/labels";
import type { IDetailProps } from "./interface";
import { labels } from "./labels";

export function DetailEditor(props: IDetailProps) {
  const text = labels(props.language);
  const [snapshot, setSnapshot] = useState(props.data);
  const [conflict, setConflict] = useState(false);
  const [reloading, setReloading] = useState(false);
  const [saved, setSaved] = useState(false);

  async function save(content: IPrivateWidgetContent) {
    setSaved(false);
    const updated = await api.updateProtectedWidgetAdmin({
      widgetId: snapshot.id,
      data: { ...content, expectedUpdatedAt: snapshot.updatedAt },
    });
    setSnapshot(updated);
    setSaved(true);
  }

  function onSaveError(error: unknown) {
    const status = (error as { status?: number } | null)?.status;
    if (status === 409) {
      setConflict(true);
      return text.conflict;
    }
    if (status === 401 || status === 403 || status === 404) {
      props.onAccessDenied();
      return "";
    }
    return text.saveError;
  }

  async function reload() {
    setReloading(true);
    try {
      const current = await props.reload();
      if (current) {
        setSnapshot(current);
        setConflict(false);
      }
    } finally {
      setReloading(false);
    }
  }

  return (
    <div className="space-y-5">
      <dl className="space-y-3 rounded-md bg-muted/50 p-3 text-sm">
        <div>
          <dt className="font-medium">{text.version}</dt>
          <dd className="break-all font-mono text-xs text-muted-foreground">
            <time dateTime={snapshot.updatedAt}>{snapshot.updatedAt}</time>
          </dd>
        </div>
        <div>
          <dt className="font-medium">{text.placements}</dt>
          <dd>
            {props.data.placements.length ? (
              <ul className="space-y-1">
                {props.data.placements.map((placement) => (
                  <li
                    key={placement.id}
                    className="break-all font-mono text-xs text-muted-foreground"
                  >
                    {placement.articleId}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-muted-foreground">{text.noPlacements}</p>
            )}
          </dd>
        </div>
      </dl>
      {props.data.placements.length > 0 ? (
        <p className="text-sm text-muted-foreground">{text.publicationTitle}</p>
      ) : null}
      <PrivateWidgetEditor
        key={snapshot.updatedAt}
        language={props.language}
        content={snapshot}
        legend={text.fields}
        saveLabel={editorLabels(props.language).save}
        saveDisabled={conflict}
        onSave={save}
        onSaveError={onSaveError}
        close={props.onClose}
      />
      {conflict ? (
        <Button
          type="button"
          variant="outline"
          disabled={reloading}
          onClick={reload}
        >
          {reloading ? text.reloading : text.reload}
        </Button>
      ) : null}
      {saved ? (
        <p role="status" className="text-sm">
          {text.saved}
        </p>
      ) : null}
    </div>
  );
}
