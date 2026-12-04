"use client";

import { IComponentPropsExtended, variant, IModel } from "./interface";
import { api } from "@sps/ecommerce/models/product/sdk/client";
import { MetadataField } from "@sps/shared-frontend-components/singlepage/admin/metadata-editor/field";
import { useRef } from "react";
import { useForm } from "react-hook-form";
import { FormField } from "@sps/ui-adapter";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  variants,
  insertSchema,
  types,
} from "@sps/ecommerce/models/product/sdk/model";
import { Component as ParentAdminForm } from "@sps/shared-frontend-components/singlepage/admin/form/Component";
import { Component as AgregatedInput } from "@sps/shared-frontend-components/singlepage/admin/agregated-input/Component";
import { internationalization } from "@sps/shared-configuration";
import { useGetAdminFormState } from "@sps/shared-frontend-client-hooks";
import { randomWordsGenerator } from "@sps/shared-utils";

export function Component(props: IComponentPropsExtended) {
  const expectedMetadata = useRef(props.data?.metadata || {});
  const updateEntity = api.update();
  const createEntity = api.create();

  const { status } = useGetAdminFormState({
    updateEntity,
    createEntity,
  });

  const form = useForm({
    resolver: zodResolver(insertSchema),
    defaultValues: {
      metadata: props.data?.metadata || {},
      variant: props.data?.variant || "default",
      title: props.data?.title || {},
      description: props.data?.description || {},
      shortDescription: props.data?.shortDescription || {},
      kind: props.data?.kind || "physical",
      type: props.data?.type || "one_off",
      singleUnitPerOrder: props.data?.singleUnitPerOrder ?? false,
      slug: props.data?.slug || randomWordsGenerator({ type: "slug" }),
      adminTitle:
        props.data?.adminTitle || randomWordsGenerator({ type: "title" }),
    },
  });

  async function onSubmit(data: z.infer<typeof insertSchema>) {
    if (props.data?.id) {
      updateEntity.mutate(
        {
          id: props.data.id,
          data: { ...data, _expectedMetadata: expectedMetadata.current },
        },
        {
          onSuccess: (record) => {
            expectedMetadata.current = record.metadata;
          },
        },
      );
      return;
    }

    createEntity.mutate({
      data,
    });
  }

  return (
    <ParentAdminForm<IModel, typeof variant>
      {...props}
      module="ecommerce"
      form={form}
      id={props.data?.id}
      onSubmit={onSubmit}
      variant={props.variant}
      name="product"
      status={status}
    >
      <div className="flex flex-col gap-6">
        <MetadataField form={form} />
        <FormField
          ui="shadcn"
          type="text"
          name="adminTitle"
          label="Admin Title"
          form={form}
          placeholder="Type admin title"
        />
        <AgregatedInput title="Title">
          {internationalization.languages.map((language) => {
            return (
              <FormField
                key={language.code}
                ui="shadcn"
                type="text"
                name={`title.${language.code}`}
                label={language.title}
                form={form}
                placeholder="Type title"
              />
            );
          })}
        </AgregatedInput>
        <AgregatedInput title="Short Description">
          {internationalization.languages.map((language) => {
            return (
              <FormField
                key={language.code}
                ui="shadcn"
                type="text"
                name={`shortDescription.${language.code}`}
                label={language.title}
                form={form}
                placeholder="Type short description"
              />
            );
          })}
        </AgregatedInput>
        <AgregatedInput title="Description">
          {internationalization.languages.map((language) => {
            return (
              <FormField
                key={language.code}
                ui="shadcn"
                type="tiptap"
                name={`description.${language.code}`}
                label={language.title}
                form={form}
                placeholder="Type description"
              />
            );
          })}
        </AgregatedInput>
        <FormField
          ui="shadcn"
          type="text"
          name="slug"
          label="Slug"
          form={form}
          placeholder="Type slug"
        />
        <FormField
          ui="shadcn"
          type="text"
          label="Kind"
          name="kind"
          form={form}
          placeholder="physical, digital, service, tax, commission…"
        />
        <FormField
          ui="shadcn"
          type="select"
          label="Type"
          name="type"
          form={form}
          placeholder="Select type"
          options={types.map((type) => [type, type])}
        />
        <FormField
          ui="shadcn"
          type="checkbox"
          name="singleUnitPerOrder"
          label="Limit to one unit per order"
          form={form}
          className="flex flex-row items-center gap-2"
          inputClassName="w-4"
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
        {props.productsToAttributes
          ? props.productsToAttributes({
              language: props.language,
              data: props.data,

              isServer: props.isServer,
            })
          : null}
        {props.ordersToProducts
          ? props.ordersToProducts({
              language: props.language,
              data: props.data,

              isServer: props.isServer,
            })
          : null}
        {props.categoriesToProducts
          ? props.categoriesToProducts({
              language: props.language,
              data: props.data,

              isServer: props.isServer,
            })
          : null}
        {props.storesToProducts
          ? props.storesToProducts({
              language: props.language,
              data: props.data,

              isServer: props.isServer,
            })
          : null}
        {props.productsToFileStorageModuleWidgets
          ? props.productsToFileStorageModuleWidgets({
              language: props.language,
              data: props.data,

              isServer: props.isServer,
            })
          : null}
        {props.widgetsToProducts
          ? props.widgetsToProducts({
              language: props.language,
              data: props.data,

              isServer: props.isServer,
            })
          : null}
        {props.productsToWebsiteBuilderModuleWidgets
          ? props.productsToWebsiteBuilderModuleWidgets({
              language: props.language,
              data: props.data,

              isServer: props.isServer,
            })
          : null}
      </div>
    </ParentAdminForm>
  );
}
