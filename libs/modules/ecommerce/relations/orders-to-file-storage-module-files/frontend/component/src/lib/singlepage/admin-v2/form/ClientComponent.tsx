"use client";

import { IComponentPropsExtended, variant, IModel } from "./interface";
import {
  editableOrderFileVariants,
  insertSchema,
  isEditableOrderFileLink,
} from "@sps/ecommerce/relations/orders-to-file-storage-module-files/sdk/model";
import { api } from "@sps/ecommerce/relations/orders-to-file-storage-module-files/sdk/client";
import { useForm } from "react-hook-form";
import { FormField } from "@sps/ui-adapter";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { Component as Order } from "@sps/ecommerce/models/order/frontend/component/admin-v2-select-input";
import { Component as FileStorageModuleFile } from "@sps/file-storage/models/file/frontend/component/admin-v2-select-input";
import { Component as ParentAdminForm } from "@sps/shared-frontend-components/singlepage/admin-v2/form/Component";
import { useGetAdminFormState } from "@sps/shared-frontend-client-hooks";

const formSchema = insertSchema
  .pick({
    orderId: true,
    fileStorageModuleFileId: true,
    className: true,
    orderIndex: true,
    variant: true,
  })
  .extend({ variant: z.enum(editableOrderFileVariants) });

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
      variant:
        editableOrderFileVariants.find(
          (variant) => variant === props.data?.variant,
        ) ?? "default",
      orderId: props.data?.orderId || "",
      orderIndex: props.data?.orderIndex || 0,
      className: props.data?.className || "",
      fileStorageModuleFileId: props.data?.fileStorageModuleFileId || "",
    },
  });

  function onSubmit(data: z.infer<typeof formSchema>) {
    if (props.data?.id) {
      updateEntity.mutate({ id: props.data?.id, data });
      return;
    }

    createEntity.mutate({
      data,
    });
  }

  if (props.data?.id && !isEditableOrderFileLink(props.data)) {
    return <p className="p-6">This order file link is read-only.</p>;
  }

  return (
    <ParentAdminForm<IModel, typeof variant>
      {...props}
      isServer={false}
      module="ecommerce"
      form={form}
      id={props.data?.id}
      onSubmit={onSubmit}
      variant={props.variant}
      name="orders-to-file-storage-module-files"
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
          options={editableOrderFileVariants.map((variant) => [
            variant,
            variant,
          ])}
        />

        <Order
          language={props.language}
          isServer={false}
          variant="admin-v2-select-input"
          formFieldName="orderId"
          form={form}
        />

        <FileStorageModuleFile
          language={props.language}
          isServer={false}
          variant="admin-v2-select-input"
          formFieldName="fileStorageModuleFileId"
          form={form}
        />
      </div>
    </ParentAdminForm>
  );
}
