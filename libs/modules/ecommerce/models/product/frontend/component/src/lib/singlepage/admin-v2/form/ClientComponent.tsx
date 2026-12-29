"use client";

import { IComponentPropsExtended, variant, IModel } from "./interface";
import { api } from "@sps/ecommerce/models/product/sdk/client";
import { MetadataField } from "@sps/shared-frontend-components/singlepage/admin/metadata-editor/field";
import { useForm } from "react-hook-form";
import { FormField } from "@sps/ui-adapter";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  variants,
  insertSchema,
  types,
} from "@sps/ecommerce/models/product/sdk/model";
import { Component as ParentAdminForm } from "@sps/shared-frontend-components/singlepage/admin-v2/form/Component";
import { Component as AgregatedInput } from "@sps/shared-frontend-components/singlepage/admin-v2/agregated-input/Component";
import { internationalization } from "@sps/shared-configuration";
import { useGetAdminFormState } from "@sps/shared-frontend-client-hooks";
import { randomWordsGenerator } from "@sps/shared-utils";
import { useMemo, useRef } from "react";

export function Component(props: IComponentPropsExtended) {
  const expectedMetadata = useRef(props.data?.metadata || {});
  const updateEntity = api.update({
    id: props.data?.id ?? "",
  });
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

  const relationSections = useMemo(() => {
    return [
      {
        id: "products-to-attributes",
        title: "Attributes",
        render: props.productsToAttributes,
      },
      {
        id: "orders-to-products",
        title: "Orders",
        render: props.ordersToProducts,
      },
      {
        id: "categories-to-products",
        title: "Categories",
        render: props.categoriesToProducts,
      },
      {
        id: "stores-to-products",
        title: "Stores",
        render: props.storesToProducts,
      },
      {
        id: "widgets-to-products",
        title: "Widgets",
        render: props.widgetsToProducts,
      },
      {
        id: "products-to-file-storage-module-files",
        title: "Files",
        render: props.productsToFileStorageModuleWidgets,
      },
      {
        id: "products-to-website-builder-module-widgets",
        title: "Website Widgets",
        render: props.productsToWebsiteBuilderModuleWidgets,
      },
    ].filter(
      (
        section,
      ): section is {
        id: string;
        title: string;
        render: NonNullable<typeof section.render>;
      } => Boolean(section.render),
    );
  }, [
    props.productsToAttributes,
    props.ordersToProducts,
    props.categoriesToProducts,
    props.storesToProducts,
    props.widgetsToProducts,
    props.productsToFileStorageModuleWidgets,
    props.productsToWebsiteBuilderModuleWidgets,
  ]);

  return (
    <ParentAdminForm<IModel, typeof variant>
      {...props}
      isServer={false}
      module="ecommerce"
      form={form}
      id={props.data?.id}
      onSubmit={onSubmit}
      variant={props.variant}
      name="product"
      relationSections={relationSections.map((section) => ({
        id: section.id,
        title: section.title,
        content: section.render({
          language: props.language,
          data: props.data,
          isServer: false,
        }),
      }))}
      status={status}
    >
      <div className="flex flex-col gap-6">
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
          placeholder="physical, digital, deposit, service, tax, commission…"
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
        <MetadataField form={form} />
      </div>
    </ParentAdminForm>
  );
}
