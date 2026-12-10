"use client";

import { type FormEvent, useRef, useState } from "react";
import { api as subjectApi } from "@sps/rbac/models/subject/sdk/client";
import {
  connectionCommand,
  type IProviderConnection,
  type IProviderType,
  type IConnectionCommand,
} from "@sps/rbac/models/subject/sdk/model/src/lib/provider-connections";
import { Button, Input } from "@sps/shared-ui-shadcn";
import { ModelFields, readModels } from "./ModelFields";
import { keyLabels } from "./labels";

interface IKeyProps {
  actorId: string;
  subjectId: string;
  storeId?: string;
  language: string;
}

function KeyForm({
  connection,
  language,
  pending,
  submit,
  invalid,
}: {
  connection?: IProviderConnection;
  language: string;
  pending: boolean;
  submit: (data: FormData, provider: IProviderType) => void;
  invalid: string;
}) {
  const t = keyLabels(language);
  const [provider, setProvider] = useState<IProviderType>(
    connection?.provider ?? "openai",
  );
  const [editingModels, setEditingModels] = useState(false);
  return (
    <form
      className="grid max-w-xl gap-3"
      onSubmit={(event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        const form = event.currentTarget;
        const values = new FormData(form);
        const input = form.elements.namedItem("secret") as HTMLInputElement;
        input.value = "";
        submit(values, provider);
      }}
    >
      <fieldset disabled={pending} className="grid gap-3">
        {!connection && (
          <>
            <label className="grid gap-1 text-sm">
              {t.provider}
              <select
                className="rounded-md border bg-background p-2"
                aria-label={t.provider}
                value={provider}
                onChange={(event) =>
                  setProvider(event.target.value as IProviderType)
                }
              >
                <option value="openai">OpenAI</option>
                <option value="openrouter">OpenRouter</option>
              </select>
            </label>
            <label className="grid gap-1 text-sm">
              {t.label}
              <Input name="label" required maxLength={150} />
            </label>
            <label className="grid gap-1 text-sm">
              {t.account}
              <Input name="externalAccount" required maxLength={150} />
            </label>
          </>
        )}
        <label className="grid gap-1 text-sm">
          {t.secret}
          <Input
            type="password"
            name="secret"
            autoComplete="new-password"
            spellCheck={false}
            required
            minLength={8}
            maxLength={8192}
            pattern="\S+"
          />
        </label>
        {(!connection && provider === "openrouter") || editingModels ? (
          <>
            <input type="hidden" name="editModels" value="true" />
            <ModelFields
              key={provider}
              language={language}
              required={provider === "openrouter"}
              models={connection?.models}
            />
          </>
        ) : (
          <Button
            type="button"
            className="w-fit"
            variant="outline"
            onClick={() => setEditingModels(true)}
          >
            {t.models}
          </Button>
        )}
        <Button type="submit" className="w-fit">
          {connection ? t.rotate : t.save}
        </Button>
      </fieldset>
      {invalid && (
        <p role="alert" className="text-sm text-destructive">
          {invalid}
        </p>
      )}
    </form>
  );
}

export function SubjectProviderKey({
  actorId,
  subjectId,
  storeId,
  language,
}: IKeyProps) {
  const t = keyLabels(language);
  const query = subjectApi.useSubjectProviderConnection({
    id: actorId,
    subjectId,
    storeId,
  });
  const denied = [401, 403].includes(
    (query.error as { status?: number } | null)?.status ?? 0,
  );
  const data = denied ? undefined : query.data;
  const connection = data?.connections.find(
    (item) => item.subjectId === subjectId && item.active,
  );
  const [pending, setPending] = useState(false);
  const submitting = useRef(false);
  const [confirmingVersion, setConfirmingVersion] = useState<string>();
  const [feedback, setFeedback] = useState("");
  const [error, setError] = useState("");
  const target = { ...(storeId && { storeId }), subjectId };
  async function change(command: IConnectionCommand) {
    if (submitting.current) return;
    submitting.current = true;
    setPending(true);
    setFeedback("");
    setError("");
    try {
      await subjectApi.changeProviderConnection({
        id: actorId,
        storeId,
        data: command,
      });
      setConfirmingVersion(undefined);
      setFeedback(command.operation === "revoke" ? t.revoked : t.saved);
    } catch (reason) {
      const status = (reason as { status?: number } | null)?.status;
      setError(
        status === 409 ? t.conflict : status === 403 ? t.denied : t.failed,
      );
      if (status === 409 || status === 403) await query.refetch();
    } finally {
      submitting.current = false;
      setPending(false);
    }
  }
  function submit(form: FormData, provider: IProviderType) {
    setFeedback("");
    const secret = form.get("secret");
    const models = form.has("editModels") ? { models: readModels(form) } : {};
    const parsed = connectionCommand.safeParse(
      connection
        ? {
            ...target,
            ...models,
            operation: "rotate",
            connectionId: connection.id,
            expectedVersion: connection.version,
            secret,
          }
        : {
            ...target,
            ...models,
            operation: "connect",
            label: form.get("label"),
            externalAccount: form.get("externalAccount"),
            provider,
            secret,
          },
    );
    if (parsed.success) void change(parsed.data);
    else setError(t.invalid);
  }
  return (
    <section
      aria-label={t.title}
      className="grid gap-4 rounded-2xl border border-border bg-card p-4 sm:p-5"
    >
      <h2 className="text-xl font-semibold">{t.title}</h2>
      {!data ? (
        <>
          {denied ? (
            <p role="alert">{t.denied}</p>
          ) : query.isPending ? (
            <p role="status">{t.loading}</p>
          ) : (
            <>
              <p role="alert">{t.unavailable}</p>
              <Button
                type="button"
                variant="outline"
                className="w-fit"
                onClick={() => void query.refetch()}
              >
                {t.retry}
              </Button>
            </>
          )}
        </>
      ) : (
        <>
          <p className="text-sm">
            {connection
              ? [
                  t.active,
                  connection.provider === "openai" ? "OpenAI" : "OpenRouter",
                  connection.label,
                  connection.externalAccount,
                ].join(" · ")
              : t.missing}
          </p>
          <KeyForm
            key={connection?.version ?? subjectId}
            connection={connection}
            language={language}
            submit={submit}
            pending={pending}
            invalid={error}
          />
          {connection &&
            (confirmingVersion === connection.version ? (
              <div className="grid justify-items-start gap-2">
                <p>{t.confirmRevoke}</p>
                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    variant="destructive"
                    disabled={pending}
                    onClick={() =>
                      void change({
                        ...target,
                        operation: "revoke",
                        connectionId: connection.id,
                        expectedVersion: connection.version,
                      })
                    }
                  >
                    {t.confirm}
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    disabled={pending}
                    onClick={() => setConfirmingVersion(undefined)}
                  >
                    {t.cancel}
                  </Button>
                </div>
              </div>
            ) : (
              <Button
                className="w-fit"
                variant="outline"
                type="button"
                disabled={pending}
                onClick={() => setConfirmingVersion(connection.version)}
              >
                {t.revoke}
              </Button>
            ))}
          {feedback && <p role="status">{feedback}</p>}
        </>
      )}
    </section>
  );
}
