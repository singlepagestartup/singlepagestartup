"use client";

import { ProviderKeyFieldsSkeleton } from "./Skeleton";
import { type FormEvent, useId, useRef, useState } from "react";
import { api } from "@sps/rbac/models/subject/sdk/client";
import {
  providerConnectBody,
  providerRotateBody,
  type IProviderConnection,
  type IProviderType,
} from "@sps/rbac/models/subject/sdk/model/src/lib/provider-connections";
import { Button, Input } from "@sps/shared-ui-shadcn";
import { ModelFields, readModels } from "./ModelFields";
import { keyLabels } from "./labels";

interface IKeyProps {
  actorId: string;
  subjectId: string;
  storeId?: string;
  inDialog?: boolean;
  language: string;
}

interface IKeyDetailsProps {
  connection: IProviderConnection;
  language: string;
}

function KeyDetails({ connection, language }: IKeyDetailsProps) {
  const t = keyLabels(language);
  const id = useId();
  return (
    <dl className="grid min-w-0 gap-3 rounded-xl border border-border bg-muted/40 p-4 text-sm">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3">
        <dt id={id + "-key"} className="font-medium">
          {t.current}
        </dt>
        <dd
          aria-labelledby={id + "-key"}
          className="font-mono tracking-wider"
          dir="ltr"
        >
          {connection.maskedKey ?? "••••••••"}
        </dd>
      </div>
      {[
        [
          t.provider,
          connection.provider === "openai" ? "OpenAI" : "OpenRouter",
        ],
        [t.label, connection.label],
        [t.accountName, connection.externalAccount],
      ].map(([label, value], index) => (
        <div key={label} className="grid min-w-0 gap-1 sm:grid-cols-2 sm:gap-4">
          <dt id={id + "-field-" + index} className="text-muted-foreground">
            {label}
          </dt>
          <dd
            aria-labelledby={id + "-field-" + index}
            className="min-w-0 font-medium wrap-anywhere sm:text-right"
          >
            {value}
          </dd>
        </div>
      ))}
    </dl>
  );
}

interface IKeyFormProps {
  connection?: IProviderConnection;
  language: string;
  pending: boolean;
  submit: (data: FormData, provider: IProviderType) => void;
  canEditModels: boolean;
  onCancel: () => void;
}

function KeyForm({
  connection,
  language,
  pending,
  submit,
  canEditModels,
  onCancel,
}: IKeyFormProps) {
  const t = keyLabels(language);
  const [provider, setProvider] = useState<IProviderType>(
    connection?.provider ?? "openai",
  );
  const [editingModels, setEditingModels] = useState(false);
  const sameProvider = provider === connection?.provider;
  const needsModels = provider === "openrouter" && !sameProvider;
  return (
    <form
      className="grid w-full min-w-0 max-w-xl gap-4"
      onSubmit={(event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        const form = event.currentTarget;
        const values = new FormData(form);
        const input = form.elements.namedItem("secret") as HTMLInputElement;
        input.value = "";
        submit(values, provider);
      }}
    >
      <fieldset disabled={pending} className="grid min-w-0 gap-4">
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
          <Input
            name="label"
            defaultValue={connection?.label}
            required
            maxLength={150}
          />
        </label>
        <label className="grid gap-1 text-sm">
          {t.account}
          <Input
            key={provider}
            name="externalAccount"
            defaultValue={sameProvider ? connection?.externalAccount : ""}
            required
            maxLength={150}
          />
        </label>
        <label className="grid gap-1 text-sm">
          {t.secret}
          <Input
            key={provider}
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
        {needsModels || (canEditModels && editingModels) ? (
          <>
            <input type="hidden" name="editModels" value="true" />
            <ModelFields
              key={provider}
              language={language}
              required={provider === "openrouter"}
              models={sameProvider ? connection?.models : undefined}
            />
          </>
        ) : (
          canEditModels && (
            <Button
              type="button"
              className="w-fit"
              variant="outline"
              onClick={() => setEditingModels(true)}
            >
              {t.models}
            </Button>
          )
        )}
        <div className="flex flex-wrap items-center gap-2 pt-1">
          {connection && (
            <Button
              type="button"
              variant="outline"
              className="w-fit px-3 sm:px-4"
              onClick={onCancel}
            >
              {t.cancel}
            </Button>
          )}
          <Button type="submit" className="ml-auto w-fit px-3 sm:px-4">
            {t.save}
          </Button>
        </div>
      </fieldset>
    </form>
  );
}

export function SubjectProviderKey({
  actorId,
  subjectId,
  storeId,
  inDialog,
  language,
}: IKeyProps) {
  const t = keyLabels(language);
  const query = api.useSubjectProviderConnection({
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
  const [action, setAction] = useState<{
    mode: "replace" | "revoke";
    version: string;
  }>();
  const mode =
    action && action.version === connection?.version ? action.mode : undefined;
  const [feedback, setFeedback] = useState("");
  const [error, setError] = useState("");
  const target = { id: actorId, agentSubjectId: subjectId };
  function show(mode?: "replace" | "revoke") {
    setError("");
    setFeedback("");
    setAction(
      connection && mode ? { mode, version: connection.version } : undefined,
    );
  }

  async function save(request: () => Promise<unknown>, feedback: string) {
    if (submitting.current) return;
    submitting.current = true;
    setPending(true);
    setFeedback("");
    setError("");
    try {
      await request();
      setAction(undefined);
      setFeedback(feedback);
    } catch (reason) {
      const status = (reason as { status?: number } | null)?.status;
      setError(
        status === 409 ? t.conflict : status === 403 ? t.denied : t.failed,
      );
      if (status === 409 || status === 403) {
        setAction(undefined);
        await query.refetch();
      }
    } finally {
      submitting.current = false;
      setPending(false);
    }
  }
  function submit(form: FormData, provider: IProviderType) {
    setFeedback("");
    const editModels =
      form.has("editModels") &&
      (!storeId ||
        (provider === "openrouter" && provider !== connection?.provider));
    const values = {
      provider,
      label: form.get("label"),
      externalAccount: form.get("externalAccount"),
      secret: form.get("secret"),
      ...(editModels && { models: readModels(form) }),
    };
    if (connection) {
      if (mode !== "replace") return;
      const parsed = providerRotateBody.safeParse({
        ...values,
        expectedVersion: connection.version,
      });
      if (!parsed.success) return setError(t.invalid);
      const input = {
        ...target,
        connectionId: connection.id,
        data: parsed.data,
      };
      void save(
        () =>
          storeId
            ? api.rotateStoreProvider({ ...input, storeId })
            : api.rotateAdminProvider(input),
        t.saved,
      );
      return;
    }
    const parsed = providerConnectBody.safeParse(values);
    if (!parsed.success) return setError(t.invalid);
    const input = { ...target, data: parsed.data };
    void save(
      () =>
        storeId
          ? api.connectStoreProvider({ ...input, storeId })
          : api.connectAdminProvider(input),
      t.saved,
    );
  }
  function revoke() {
    if (!connection || mode !== "revoke") return;
    const input = {
      ...target,
      connectionId: connection.id,
      expectedVersion: connection.version,
    };
    void save(
      () =>
        storeId
          ? api.revokeStoreProvider({ ...input, storeId })
          : api.revokeAdminProvider(input),
      t.revoked,
    );
  }
  return (
    <section
      aria-label={t.title}
      className={
        inDialog
          ? "grid min-w-0 gap-4"
          : "grid gap-4 rounded-2xl border border-border bg-card p-4 sm:p-5"
      }
    >
      {!inDialog && <h2 className="text-xl font-semibold">{t.title}</h2>}
      {!data ? (
        <>
          {denied ? (
            <p role="alert">{t.denied}</p>
          ) : query.isPending ? (
            <ProviderKeyFieldsSkeleton language={language} />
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
          {connection && mode !== "replace" && (
            <KeyDetails connection={connection} language={language} />
          )}
          {!connection && (
            <p className="text-sm text-muted-foreground">{t.missing}</p>
          )}
          {connection && !mode && (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Button
                type="button"
                variant="outline"
                className="w-fit px-3 text-destructive hover:bg-destructive-surface hover:text-destructive sm:px-4"
                disabled={pending}
                onClick={() => show("revoke")}
              >
                {t.revoke}
              </Button>
              <Button
                type="button"
                className="w-fit px-3 sm:px-4"
                disabled={pending}
                onClick={() => show("replace")}
              >
                {t.replace}
              </Button>
            </div>
          )}
          {mode === "revoke" && (
            <div className="grid gap-4">
              <p className="text-sm">{t.confirmRevoke}</p>
              <div className="flex flex-wrap justify-between gap-2">
                <Button
                  type="button"
                  variant="outline"
                  className="w-fit px-3 sm:px-4"
                  disabled={pending}
                  onClick={() => show()}
                >
                  {t.cancel}
                </Button>
                <Button
                  type="button"
                  variant="destructive"
                  className="w-fit px-3 sm:px-4"
                  disabled={pending}
                  onClick={revoke}
                >
                  {t.confirm}
                </Button>
              </div>
            </div>
          )}
          {(!connection || mode === "replace") && (
            <KeyForm
              key={connection?.version ?? subjectId}
              connection={connection}
              language={language}
              submit={submit}
              pending={pending}
              canEditModels={!storeId}
              onCancel={() => show()}
            />
          )}
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          {feedback && <p role="status">{feedback}</p>}
        </>
      )}
    </section>
  );
}
