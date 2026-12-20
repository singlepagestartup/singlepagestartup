"use client";

import { IComponentPropsExtended, variant, IModel } from "./interface";
import { api as subjectsToEcommerceModuleStoresApi } from "@sps/rbac/relations/subjects-to-ecommerce-module-stores/sdk/client";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  variants,
  insertSchema,
} from "@sps/rbac/relations/subjects-to-ecommerce-module-stores/sdk/model";
import { FormField } from "@sps/ui-adapter";
import { Component as ParentAdminForm } from "@sps/shared-frontend-components/singlepage/admin-v2/form/Component";
import { useGetAdminFormState } from "@sps/shared-frontend-client-hooks";
import { Component as Subject } from "@sps/rbac/models/subject/frontend/component";
import { Component as EcommerceModuleStore } from "@sps/ecommerce/models/store/frontend/component";

export function Component(props: IComponentPropsExtended) {
  const updateEntity = subjectsToEcommerceModuleStoresApi.update({
    id: props.data?.id ?? "",
  });
  const createEntity = subjectsToEcommerceModuleStoresApi.create();

  const { status } = useGetAdminFormState({
    updateEntity,
    createEntity,
  });

  const form = useForm({
    resolver: zodResolver(insertSchema),
    defaultValues: {
      variant: props.data?.variant || "default",
      className: props.data?.className || "",
      orderIndex: props.data?.orderIndex || 0,
      subjectId: props.subjectId ?? props.data?.subjectId ?? "",
      ecommerceModuleStoreId:
        props.ecommerceModuleStoreId ??
        props.data?.ecommerceModuleStoreId ??
        "",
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
      module="rbac"
      form={form}
      id={props.data?.id}
      onSubmit={onSubmit}
      variant={props.variant}
      name="subjects-to-ecommerce-module-stores"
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
          label="Class Name"
          name="className"
          form={form}
          placeholder="Type class name"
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
        {props.subjectId ? (
          <div className="space-y-1">
            <p className="text-sm font-medium">Subject</p>
            <p className="break-all font-mono text-sm">{props.subjectId}</p>
          </div>
        ) : (
          <Subject
            language={props.language}
            isServer={false}
            variant="admin-v2-select-input"
            formFieldName="subjectId"
            form={form}
          />
        )}
        {props.ecommerceModuleStoreId ? (
          <div className="space-y-1">
            <p className="text-sm font-medium">Store</p>
            <p className="break-all font-mono text-sm">
              {props.ecommerceModuleStoreId}
            </p>
          </div>
        ) : (
          <EcommerceModuleStore
            language={props.language}
            isServer={false}
            variant="admin-v2-select-input"
            formFieldName="ecommerceModuleStoreId"
            form={form}
          />
        )}
      </div>
    </ParentAdminForm>
  );
}
