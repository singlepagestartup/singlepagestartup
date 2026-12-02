"use client";

import { IComponentPropsExtended, variant, IModel } from "./interface";
import { api } from "@sps/ecommerce/models/widget/sdk/client";
import { useForm } from "react-hook-form";
import { FormField } from "@sps/ui-adapter";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { variants, insertSchema } from "@sps/ecommerce/models/widget/sdk/model";
import { Component as ParentAdminForm } from "@sps/shared-frontend-components/singlepage/admin-v2/form/Component";
import { Component as AgregatedInput } from "@sps/shared-frontend-components/singlepage/admin-v2/agregated-input/Component";
import { internationalization } from "@sps/shared-configuration";
import { useGetAdminFormState } from "@sps/shared-frontend-client-hooks";
import { randomWordsGenerator } from "@sps/shared-utils";
import { useMemo } from "react";
import { ModelFormTabs } from "@sps/ecommerce/frontend/component/src/lib/admin-v2/form-tabs";

export function Component(props: IComponentPropsExtended) {
  const updateEntity = api.update();
  const createEntity = api.create();

  const { status } = useGetAdminFormState({
    updateEntity,
    createEntity,
  });

  const form = useForm({
    resolver: zodResolver(insertSchema),
    defaultValues: {
      title: props.data?.title || {},
      subtitle: props.data?.subtitle || {},
      variant: props.data?.variant || "default",
      description: props.data?.description || {},
      className: props.data?.className || "",
      anchor: props.data?.anchor || "",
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
        id: "widgets-to-categories",
        title: "Categories",
        content: props.widgetsToCategories?.({
          language: props.language,
          data: props.data,
          isServer: props.isServer,
        }),
      },
      {
        id: "widgets-to-products",
        title: "Products",
        content: props.widgetsToProducts?.({
          language: props.language,
          data: props.data,
          isServer: props.isServer,
        }),
      },
      {
        id: "widgets-to-stores",
        title: "Stores",
        content: props.widgetsToStores?.({
          language: props.language,
          data: props.data,
          isServer: props.isServer,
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
    props.widgetsToCategories,
    props.widgetsToProducts,
    props.widgetsToStores,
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
      name="widget"
      status={status}
    >
      <ModelFormTabs
        relationSections={relationSections}
        details={
          <div className="flex flex-col gap-6">
            <FormField
              ui="shadcn"
              type="text"
              label="Admin title"
              name="adminTitle"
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

            <AgregatedInput title="Subtitle">
              {internationalization.languages.map((language) => {
                return (
                  <FormField
                    key={language.code}
                    ui="shadcn"
                    type="tiptap"
                    name={`subtitle.${language.code}`}
                    label={language.title}
                    form={form}
                    placeholder="Type subtitle"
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
              label="Slug"
              name="slug"
              form={form}
              placeholder="Type slug"
            />

            <FormField
              ui="shadcn"
              type="text"
              name="anchor"
              label="Anchor"
              form={form}
              placeholder="Type anchor"
            />

            <FormField
              ui="shadcn"
              type="text"
              name="className"
              label="Class name"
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
          </div>
        }
      />
    </ParentAdminForm>
  );
}
