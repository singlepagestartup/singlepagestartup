"use client";

import { IComponentPropsExtended, variant, IModel } from "./interface";
import { api } from "@sps/blog/models/article/sdk/client";
import { MetadataField } from "@sps/shared-frontend-components/singlepage/admin/metadata-editor/field";
import { getAdminVariantOptions } from "@sps/shared-frontend-client-utils";
import { useForm } from "react-hook-form";
import { FormField } from "@sps/ui-adapter";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  variants,
  insertSchema,
  privatePublicationArticleVariant,
} from "@sps/blog/models/article/sdk/model";
import { Component as ParentAdminForm } from "@sps/shared-frontend-components/singlepage/admin-v2/form/Component";
import { Component as AgregatedInput } from "@sps/shared-frontend-components/singlepage/admin-v2/agregated-input/Component";
import { internationalization } from "@sps/shared-configuration";
import { useGetAdminFormState } from "@sps/shared-frontend-client-hooks";
import { randomWordsGenerator } from "@sps/shared-utils";
import { useMemo, useRef } from "react";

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
      className: props.data?.className || "",
      title: props.data?.title || {},
      subtitle: props.data?.subtitle || {},
      description: props.data?.description || {},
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
        id: "profiles-to-blog-module-articles",
        title: "Profiles",
        render: props.profilesToBlogModuleArticles,
      },
      {
        id: "categories-to-articles",
        title: "Categories",
        render: props.categoriesToArticles,
      },
      {
        id: "articles-to-file-storage-module-files",
        title: "Files",
        render: props.articlesToFileStorageModuleWidgets,
      },
      {
        id: "articles-to-website-builder-module-widgets",
        title: "Website widgets",
        render: props.articlesToWebsiteBuilderModuleWidgets,
      },
      {
        id: "articles-to-ecommerce-module-products",
        title: "Products",
        render: props.articlesToEcommerceModuleProducts,
      },
      {
        id: "widgets-to-articles",
        title: "Widgets",
        render: props.widgetsToArticles,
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
    props.profilesToBlogModuleArticles,
    props.categoriesToArticles,
    props.articlesToFileStorageModuleWidgets,
    props.articlesToWebsiteBuilderModuleWidgets,
    props.articlesToEcommerceModuleProducts,
    props.widgetsToArticles,
  ]);

  return (
    <ParentAdminForm<IModel, typeof variant>
      {...props}
      isServer={false}
      module="blog"
      form={form}
      id={props.data?.id}
      onSubmit={onSubmit}
      variant={props.variant}
      name="article"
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
          name="slug"
          label="Slug"
          form={form}
          placeholder="Type slug"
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
          disabled={props.data?.variant === privatePublicationArticleVariant}
          options={getAdminVariantOptions(
            variants.filter(
              (value) => value !== privatePublicationArticleVariant,
            ),
            props.data?.variant,
          )}
        />
        <MetadataField form={form} />
      </div>
    </ParentAdminForm>
  );
}
