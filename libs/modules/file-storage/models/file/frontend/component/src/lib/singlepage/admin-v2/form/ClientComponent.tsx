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
import { Component as ParentAdminForm } from "@sps/shared-frontend-components/singlepage/admin-v2/form/Component";
import {
  NEXT_PUBLIC_API_SERVICE_URL,
  randomWordsGenerator,
} from "@sps/shared-utils";
import { useGetAdminFormState } from "@sps/shared-frontend-client-hooks";
import { useMemo } from "react";
import { AlternativeTextField } from "./AlternativeTextField";

export function Component(props: IComponentPropsExtended) {
  const updateEntity = api.update();
  const createEntity = api.create();

  const { status } = useGetAdminFormState({
    updateEntity,
    createEntity,
  });

  const file = props.data?.file
    ? props.data?.file.includes("https")
      ? props.data.file
      : `${NEXT_PUBLIC_API_SERVICE_URL}/public${props.data?.file}`
    : undefined;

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
      file: file || "",
      alt: props.data?.alt ?? null,
      slug:
        props.data?.slug ||
        randomWordsGenerator({
          type: "slug",
        }),
    },
  });

  async function onSubmit(data: z.input<typeof insertSchema>) {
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
        id: "widgets-to-files",
        title: "Widgets",
        render: props.widgetsToFiles,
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
  }, [props.widgetsToFiles]);

  return (
    <ParentAdminForm<IModel, typeof variant>
      {...props}
      isServer={false}
      module="file-storage"
      form={form}
      id={props.data?.id}
      onSubmit={onSubmit}
      variant={props.variant}
      name="file"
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
        <AlternativeTextField control={form.control} />
        <FormField
          ui="shadcn"
          type="file"
          label="File"
          name="file"
          form={form}
          placeholder="Select file"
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
      </div>
    </ParentAdminForm>
  );
}
