"use client";

import { IComponentPropsExtended, variant, IModel } from "./interface";
import {
  variants,
  insertSchema,
} from "@sps/ecommerce/relations/orders-to-billing-module-payment-intents/sdk/model";
import { api } from "@sps/ecommerce/relations/orders-to-billing-module-payment-intents/sdk/client";
import { useForm } from "react-hook-form";
import { FormField } from "@sps/ui-adapter";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { Component as Order } from "@sps/ecommerce/models/order/frontend/component/admin-v2-select-input";
import { Component as BillingModulePaymentIntent } from "@sps/billing/models/payment-intent/frontend/component/admin-v2-select-input";
import { Component as ParentAdminForm } from "@sps/shared-frontend-components/singlepage/admin-v2/form/Component";
import { useGetAdminFormState } from "@sps/shared-frontend-client-hooks";

export function Component(props: IComponentPropsExtended) {
  const updateEntity = api.update();
  const createEntity = api.create();

  const { status } = useGetAdminFormState({
    updateEntity,
    createEntity,
  });

  const form = useForm<z.infer<typeof insertSchema>>({
    resolver: zodResolver(insertSchema),
    defaultValues: {
      variant: props.data?.variant || "default",
      orderId: props.data?.orderId || "",
      orderIndex: props.data?.orderIndex || 0,
      className: props.data?.className || "",
      billingModulePaymentIntentId:
        props.data?.billingModulePaymentIntentId || "",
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
      module="ecommerce"
      form={form}
      id={props.data?.id}
      onSubmit={onSubmit}
      variant={props.variant}
      name="orders-to-billing-module-payment-intents"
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

        <Order
          language={props.language}
          isServer={false}
          variant="admin-v2-select-input"
          formFieldName="orderId"
          form={form}
        />

        <BillingModulePaymentIntent
          language={props.language}
          isServer={false}
          variant="admin-v2-select-input"
          formFieldName="billingModulePaymentIntentId"
          form={form}
        />
      </div>
    </ParentAdminForm>
  );
}
