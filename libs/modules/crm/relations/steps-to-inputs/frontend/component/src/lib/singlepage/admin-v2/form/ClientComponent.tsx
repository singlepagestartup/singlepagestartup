"use client";

import { IComponentPropsExtended, variant, IModel } from "./interface";
import { api as stepsToInputsApi } from "@sps/crm/relations/steps-to-inputs/sdk/client";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  variants,
  insertSchema,
} from "@sps/crm/relations/steps-to-inputs/sdk/model";
import { FormField } from "@sps/ui-adapter";
import { Component as ParentAdminForm } from "@sps/shared-frontend-components/singlepage/admin-v2/form/Component";
import { Component as AgregatedInput } from "@sps/shared-frontend-components/singlepage/admin-v2/agregated-input/Component";
import { internationalization } from "@sps/shared-configuration";
import { useGetAdminFormState } from "@sps/shared-frontend-client-hooks";
import { Component as Step } from "@sps/crm/models/step/frontend/component";
import { Component as Input } from "@sps/crm/models/input/frontend/component";

export function Component(props: IComponentPropsExtended) {
  const updateEntity = stepsToInputsApi.update();
  const createEntity = stepsToInputsApi.create();

  const { status } = useGetAdminFormState({
    updateEntity,
    createEntity,
  });

  const form = useForm<z.infer<typeof insertSchema>>({
    resolver: zodResolver(insertSchema),
    defaultValues: {
      variant: props.data?.variant || "default",
      className: props.data?.className || "",
      orderIndex: props.data?.orderIndex || 0,
      stepId: props.data?.stepId || "",
      inputId: props.data?.inputId || "",
    },
  });

  async function onSubmit(data: z.infer<typeof insertSchema>) {
    if (props.data?.id) {
      updateEntity.mutate({ id: props.data?.id, data });
      return;
    }

    createEntity.mutate({
      data,
    });
  }

  return (
    <ParentAdminForm<IModel, typeof variant>
      {...props}
      isServer={false}
      module="crm"
      form={form}
      id={props.data?.id}
      onSubmit={onSubmit}
      variant={props.variant}
      name="steps-to-inputs"
      type="relation"
      status={status}
    >
      <div className="flex flex-col gap-6">
        <FormField
          ui="shadcn"
          type="number"
          label="Order index"
          name="orderIndex"
          form={form}
          placeholder="Order index"
        />

        <FormField
          ui="shadcn"
          type="text"
          name="className"
          label="Class Name"
          form={form}
          placeholder="Type class name"
        />

        <FormField
          ui="shadcn"
          type="select"
          label="Variant"
          name="variant"
          form={form}
          placeholder="Type title"
          options={variants.map((variant) => [variant, variant])}
        />

        <Step
          language={props.language}
          isServer={false}
          variant="admin-v2-select-input"
          formFieldName="stepId"
          form={form}
        />

        <Input
          language={props.language}
          isServer={false}
          variant="admin-v2-select-input"
          formFieldName="inputId"
          form={form}
        />
      </div>
    </ParentAdminForm>
  );
}
