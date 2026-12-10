"use client";

import { adminRecordUpdateSchema } from "@sps/rbac/models/execution/sdk/model";
import { useForm } from "react-hook-form";
import { useUpdateAdminRecord } from "@sps/rbac/models/execution/sdk/client";
import { Component as View } from "./Component";
import type { IComponentPropsExtended } from "./interface";

export function Component(props: IComponentPropsExtended) {
  const update = useUpdateAdminRecord();
  const form = useForm({
    defaultValues: {
      decisionInput: JSON.stringify(
        props.execution.decisionInput ?? null,
        null,
        2,
      ),
    },
  });
  function save({ decisionInput }: { decisionInput: string }) {
    let input: unknown;
    try {
      input = JSON.parse(decisionInput);
    } catch {
      form.setError("decisionInput", { message: "Enter valid JSON." });
      return;
    }
    const parsed = adminRecordUpdateSchema.safeParse({ decisionInput: input });
    if (!parsed.success) {
      form.setError("decisionInput", {
        message: "Enter a message array, a Decisions request, or null.",
      });
      return;
    }
    update.mutate({ id: props.execution.id, data: parsed.data });
  }
  return (
    <View
      {...props}
      form={form}
      onSubmit={save}
      status={update.status}
      error={update.error instanceof Error ? update.error.message : undefined}
    />
  );
}
