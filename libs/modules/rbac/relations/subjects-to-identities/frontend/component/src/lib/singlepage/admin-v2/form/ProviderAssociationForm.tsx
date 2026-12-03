"use client";

import { type FormEvent, useState } from "react";
import { api as subjectApi } from "@sps/rbac/models/subject/sdk/client";
import {
  providerCapability,
  providerTerms,
  reservationConnectionCommand,
} from "@sps/rbac/models/subject/sdk/model/src/lib/provider-connections";
import { Component as AdminForm } from "@sps/shared-frontend-components/singlepage/admin-v2/form/Component";
import { Button, Input, Label } from "@sps/shared-ui-shadcn";
import type { IProviderAssociation } from "./interface";

export function ProviderAssociationForm({
  id,
  language,
  provider,
}: {
  id: string;
  language: string;
  provider: IProviderAssociation;
}) {
  const { actorSubjectId, storeId, connection, assignment } = provider;
  const [status, setStatus] = useState<
    "idle" | "pending" | "success" | "error"
  >("idle");
  const [error, setError] = useState("");
  const terms = providerTerms.safeParse(assignment?.terms);
  const capability = providerCapability.safeParse(assignment?.capability);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (status === "pending") {
      return;
    }
    const form = event.currentTarget;
    const values = new FormData(form);
    const target = { storeId, connectionId: connection.id };
    const command = reservationConnectionCommand.safeParse(
      assignment
        ? {
            ...target,
            operation: assignment.subjectId ? "assign" : "assign-default",
            ...(assignment.subjectId && { assistantId: assignment.subjectId }),
            expectedAssignment: {
              id: assignment.id,
              identityId: assignment.identityId,
            },
            capability: capability.data,
            model: values.get("model"),
            terms: {
              ...terms.data,
              maxCostUsd: values.get("maxCostUsd"),
              workMultiplier: values.get("workMultiplier"),
            },
          }
        : {
            ...target,
            operation: "rotate",
            expectedVersion: connection.version,
            secret: values.get("secret"),
          },
    );
    if (!command.success) {
      setError(
        assignment
          ? "Check the model and rate terms."
          : "Enter a provider key without spaces.",
      );
      setStatus("error");
      return;
    }
    setStatus("pending");
    setError("");
    if (!assignment) {
      form.reset();
    }
    try {
      await subjectApi.changeProviderConnection({
        id: actorSubjectId,
        storeId,
        data: command.data,
      });
      setStatus("success");
    } catch {
      setError(
        "Couldn’t save the provider association. Refresh the record and try again.",
      );
      setStatus("error");
    }
  }

  return (
    <AdminForm
      language={language}
      isServer={false}
      variant="admin-v2-form"
      module="rbac"
      name="subjects-to-identities"
      type="relation"
      id={id}
    >
      <form className="grid gap-4" onSubmit={(event) => void submit(event)}>
        <p className="text-sm text-muted-foreground">
          {connection.label} · {connection.provider}
        </p>
        {assignment ? (
          <>
            <Label>
              <span className="mb-2 block">Model</span>
              <Input name="model" defaultValue={assignment.model} required />
            </Label>
            <Label>
              <span className="mb-2 block">Maximum cost in USD</span>
              <Input
                name="maxCostUsd"
                defaultValue={terms.data?.maxCostUsd}
                inputMode="decimal"
                required
              />
            </Label>
            <Label>
              <span className="mb-2 block">Work multiplier</span>
              <Input
                name="workMultiplier"
                defaultValue={terms.data?.workMultiplier}
                inputMode="decimal"
                required
              />
            </Label>
          </>
        ) : (
          <Label>
            <span className="mb-2 block">New provider key</span>
            <Input
              type="password"
              name="secret"
              autoComplete="new-password"
              minLength={8}
              required
            />
          </Label>
        )}
        <Button type="submit" className="w-fit" disabled={status === "pending"}>
          {assignment ? "Save changes" : "Rotate key"}
        </Button>
        {status === "success" && <p role="status">Saved.</p>}
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
      </form>
    </AdminForm>
  );
}
