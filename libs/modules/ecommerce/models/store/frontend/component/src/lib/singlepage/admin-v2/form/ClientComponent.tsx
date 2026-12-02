"use client";

import { IComponentPropsExtended, variant, IModel } from "./interface";
import { api } from "@sps/ecommerce/models/store/sdk/client";
import { useForm } from "react-hook-form";
import { FormField } from "@sps/ui-adapter";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { variants, insertSchema } from "@sps/ecommerce/models/store/sdk/model";
import { Component as ParentAdminForm } from "@sps/shared-frontend-components/singlepage/admin-v2/form/Component";
import { Component as AgregatedInput } from "@sps/shared-frontend-components/singlepage/admin-v2/agregated-input/Component";
import { internationalization } from "@sps/shared-configuration";
import { useGetAdminFormState } from "@sps/shared-frontend-client-hooks";
import { randomWordsGenerator } from "@sps/shared-utils";
import { useMemo } from "react";
import { ModelFormTabs } from "@sps/ecommerce/frontend/component/src/lib/admin-v2/form-tabs";

export function Component(props: IComponentPropsExtended) {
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
      variant: props.data?.variant || "default",
      title: props.data?.title || {},
      description: props.data?.description || {},
      shortDescription: props.data?.shortDescription || {},
      slug: props.data?.slug || randomWordsGenerator({ type: "slug" }),
      adminTitle:
        props.data?.adminTitle || randomWordsGenerator({ type: "title" }),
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

  const relationSections = useMemo(() => {
    return [
      {
        id: "stores-to-attributes",
        title: "Attributes",
        content: props.storesToAttributes?.({
          language: props.language,
          data: props.data,
          isServer: props.isServer,
        }),
      },
      {
        id: "stores-to-products",
        title: "Products",
        content: props.storesToProducts?.({
          language: props.language,
          data: props.data,
          isServer: props.isServer,
        }),
      },
      {
        id: "stores-to-orders",
        title: "Orders",
        content: props.storesToOrders?.({
          language: props.language,
          data: props.data,
          isServer: props.isServer,
        }),
      },
      {
        id: "stores-to-billing-module-wallets",
        title: "Wallets",
        content:
          props.data?.id &&
          props.storesToBillingModuleWallets?.({
            data: props.data,
            language: props.language,
          }),
      },
    ].filter(
      (
        section,
      ): section is {
        id: string;
        title: string;
        content: NonNullable<typeof section.content>;
      } => Boolean(section.content),
    );
  }, [
    props.storesToBillingModuleWallets,
    props.language,
    props.storesToAttributes,
    props.storesToProducts,
    props.storesToOrders,
    props.data,
    props.isServer,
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
      name="store"
      status={status}
    >
      <ModelFormTabs
        relationSections={relationSections}
        details={
          <div className="flex flex-col gap-6">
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
              type="select"
              label="Variant"
              name="variant"
              form={form}
              placeholder="Select variant"
              options={variants.map((variant) => [variant, variant])}
            />
          </div>
        }
      />
    </ParentAdminForm>
  );
}
