"use client";

import { type ComponentType, useEffect, useId } from "react";
import {
  useController,
  useForm,
  useWatch,
  type UseFormReturn,
} from "react-hook-form";
import { FormField, Select } from "@sps/ui-adapter";
import { Label } from "@sps/shared-ui-shadcn/label";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { api } from "@sps/host/relations/widgets-to-external-widgets/sdk/client";
import {
  variants,
  insertSchema,
} from "@sps/host/relations/widgets-to-external-widgets/sdk/model";
import { Component as ParentAdminForm } from "@sps/shared-frontend-components/singlepage/admin-v2/form/Component";
import type { IComponentProps as ISelectInputProps } from "@sps/shared-frontend-components/singlepage/admin-v2/select-input/interface";
import { useGetAdminFormState } from "@sps/shared-frontend-client-hooks";
import { Component as Widget } from "@sps/host/models/widget/frontend/component/admin-v2-select-input";
import { Component as AnalyticModuleWidget } from "@sps/analytic/models/widget/frontend/component/admin-v2-select-input";
import { Component as BillingModuleWidget } from "@sps/billing/models/widget/frontend/component/admin-v2-select-input";
import { Component as BlogModuleWidget } from "@sps/blog/models/widget/frontend/component/admin-v2-select-input";
import { Component as CrmModuleWidget } from "@sps/crm/models/widget/frontend/component/admin-v2-select-input";
import { Component as EcommerceModuleWidget } from "@sps/ecommerce/models/widget/frontend/component/admin-v2-select-input";
import { Component as FileStorageModuleWidget } from "@sps/file-storage/models/widget/frontend/component/admin-v2-select-input";
import { Component as NotificationModuleWidget } from "@sps/notification/models/widget/frontend/component/admin-v2-select-input";
import { Component as RbacModuleWidget } from "@sps/rbac/models/widget/frontend/component/admin-v2-select-input";
import { Component as SocialModuleWidget } from "@sps/social/models/widget/frontend/component/admin-v2-select-input";
import { Component as StartupModuleWidget } from "@sps/startup/models/widget/frontend/component/admin-v2-select-input";
import { Component as WebsiteBuilderModuleWidget } from "@sps/website-builder/models/widget/frontend/component/admin-v2-select-input";
import { IComponentPropsExtended, variant, IModel } from "./interface";

const externalWidgets = new Map<
  string,
  ComponentType<ISelectInputProps<{ id: string }, "admin-v2-select-input">>
>([
  ["analytic", AnalyticModuleWidget],
  ["billing", BillingModuleWidget],
  ["blog", BlogModuleWidget],
  ["crm", CrmModuleWidget],
  ["ecommerce", EcommerceModuleWidget],
  ["file-storage", FileStorageModuleWidget],
  ["notification", NotificationModuleWidget],
  ["rbac", RbacModuleWidget],
  ["social", SocialModuleWidget],
  ["startup", StartupModuleWidget],
  ["website-builder", WebsiteBuilderModuleWidget],
]);
const moduleOptions = Array.from(externalWidgets.keys(), (value) => ({
  value,
  label: value,
}));

const formSchema = insertSchema.refine(
  ({ externalWidgetId }) => externalWidgetId.trim().length > 0,
  {
    path: ["externalWidgetId"],
    message: "Select a widget from this module.",
  },
);

interface IExternalWidgetFieldsProps {
  form: UseFormReturn<z.infer<typeof formSchema>>;
  language: string;
}

function ExternalWidgetFields({ form, language }: IExternalWidgetFieldsProps) {
  const moduleId = useId();
  const { field } = useController({
    control: form.control,
    name: "externalModule",
  });
  const externalModule = field.value ?? "";
  const ExternalWidget = externalWidgets.get(externalModule);
  const externalWidgetId = useWatch({
    control: form.control,
    name: "externalWidgetId",
  });

  // The searchable selector uses setValue without requesting revalidation.
  useEffect(() => {
    if (externalWidgetId && form.getFieldState("externalWidgetId").error) {
      void form.trigger("externalWidgetId");
    }
  }, [externalWidgetId, form]);

  return (
    <>
      <div className="flex flex-col gap-2">
        <Label htmlFor={moduleId}>External module</Label>
        <Select
          ui="shadcn"
          id={moduleId}
          ref={field.ref}
          value={ExternalWidget ? externalModule : ""}
          placeholder={externalModule || "Select external module"}
          options={moduleOptions}
          onValueChange={(value) => {
            if (value === externalModule) {
              return;
            }
            form.setValue("externalWidgetId", "", { shouldDirty: true });
            field.onChange(value);
          }}
        />
      </div>
      {ExternalWidget ? (
        <ExternalWidget
          key={externalModule}
          language={language}
          isServer={false}
          variant="admin-v2-select-input"
          form={form}
          formFieldName="externalWidgetId"
        />
      ) : (
        <FormField
          ui="shadcn"
          type="text"
          label="Saved widget ID"
          name="externalWidgetId"
          form={form}
          disabled
        />
      )}
    </>
  );
}

export function Component(props: IComponentPropsExtended) {
  const updateEntity = api.update();
  const createEntity = api.create();

  const { status } = useGetAdminFormState({
    updateEntity,
    createEntity,
  });

  const form = useForm<z.infer<typeof formSchema>>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      variant: props.data?.variant || "default",
      orderIndex: props.data?.orderIndex || 0,
      className: props.data?.className || "",
      widgetId: props.data?.widgetId || "",
      externalModule: props.data?.externalModule ?? "website-builder",
      externalWidgetId: props.data?.externalWidgetId || "",
    },
  });

  if (
    !props.data?.id &&
    props.data?.externalModule !== undefined &&
    !externalWidgets.has(props.data.externalModule)
  ) {
    return (
      <p role="alert" className="p-6 text-muted-foreground">
        Host cannot display widgets from {props.data.externalModule}.
      </p>
    );
  }

  async function onSubmit(data: z.infer<typeof formSchema>) {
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
      module="host"
      form={form}
      id={props.data?.id}
      onSubmit={onSubmit}
      variant={props.variant}
      name="widgets-to-external-widgets"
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
          label="Class name"
          name="className"
          form={form}
          placeholder="Class name"
        />

        <FormField
          ui="shadcn"
          type="select"
          label="Variant"
          name="variant"
          form={form}
          placeholder="Select variant"
          options={variants.map((variant) => [variant, variant])}
        />

        <Widget
          language={props.language}
          isServer={false}
          variant="admin-v2-select-input"
          formFieldName="widgetId"
          form={form}
        />

        <ExternalWidgetFields form={form} language={props.language} />
      </div>
    </ParentAdminForm>
  );
}
