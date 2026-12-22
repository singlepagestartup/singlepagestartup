"use client";

import { IComponentPropsExtended, variant, IModel } from "./interface";
import { api } from "@sps/file-storage/models/file/sdk/client";
import { useForm } from "react-hook-form";
import { FormField } from "@sps/ui-adapter";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  variants,
  privatePublicationFileVariant,
  insertSchema,
} from "@sps/file-storage/models/file/sdk/model";
import { Component as ParentAdminForm } from "@sps/shared-frontend-components/singlepage/admin/form/Component";
import { randomWordsGenerator } from "@sps/shared-utils";
import { useGetAdminFormState } from "@sps/shared-frontend-client-hooks";
import { SeoFields } from "../../admin-v2/form/SeoFields";
import { FileSelectionField } from "../../admin-v2/form/FileSelectionField";

export function Component(props: IComponentPropsExtended) {
  const updateEntity = api.update();
  const createEntity = api.create();

  const { status } = useGetAdminFormState({
    updateEntity,
    createEntity,
  });

  const form = useForm<z.input<typeof insertSchema>>({
    resolver: zodResolver(insertSchema, undefined, { raw: true }),
    defaultValues: {
      adminTitle:
        props.data?.adminTitle ||
        randomWordsGenerator({
          type: "title",
        }),
      variant: props.data?.variant || "default",
      className: props.data?.className || "",
      containerClassName: props.data?.containerClassName || "",
      file: "",
      alt: props.data?.alt ?? null,
      title: props.data?.title ?? null,
      slug:
        props.data?.slug ||
        randomWordsGenerator({
          type: "slug",
        }),
    },
  });

  async function onSubmit(data: z.input<typeof insertSchema>) {
    if (props.data?.id) {
      const { file, ...metadata } = data;
      updateEntity.mutate({
        id: props.data.id,
        data: file instanceof File ? data : metadata,
      });
      return;
    }

    createEntity.mutate({
      data,
    });
  }

  return (
    <ParentAdminForm<IModel, typeof variant>
      {...props}
      module="file-storage"
      form={form}
      id={props.data?.id}
      onSubmit={onSubmit}
      variant={props.variant}
      name="file"
      status={status}
    >
      <div className="flex flex-col gap-6">
        <FormField
          ui="shadcn"
          type="text"
          label="Admin title"
          name="adminTitle"
          form={form}
          placeholder="Type admin title"
        />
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
          type="select"
          label="Variant"
          name="variant"
          form={form}
          placeholder="Select variant"
          disabled={props.data?.variant === privatePublicationFileVariant}
          options={variants
            .filter(
              (value) =>
                value !== privatePublicationFileVariant ||
                value === props.data?.variant,
            )
            .map((value) => [value, value])}
        />
        <FileSelectionField
          data={props.data}
          language={props.language}
          form={form}
        />
        <FormField
          ui="shadcn"
          type="text"
          label="Container class name"
          name="containerClassName"
          form={form}
          placeholder="Type container class name"
        />
        <FormField
          ui="shadcn"
          type="text"
          label="Class name"
          name="className"
          form={form}
          placeholder="Type class name"
        />
        <section className="flex flex-col gap-4 border-t pt-6">
          <h3 className="text-base font-semibold">SEO metadata</h3>
          <SeoFields control={form.control} />
        </section>
        {props.widgetsToFiles
          ? props.widgetsToFiles({
              language: props.language,
              data: props.data,

              isServer: props.isServer,
            })
          : null}
      </div>
    </ParentAdminForm>
  );
}
