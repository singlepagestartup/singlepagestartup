"use client";

import { IComponentPropsExtended, variant, IModel } from "./interface";
import { api } from "@sps/knowledge/models/chunk/sdk/client";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { variants, insertSchema } from "@sps/knowledge/models/chunk/sdk/model";
import { FormField } from "@sps/ui-adapter";
import { Component as ParentAdminForm } from "@sps/shared-frontend-components/singlepage/admin-v2/form/Component";
import { useGetAdminFormState } from "@sps/shared-frontend-client-hooks";
import { randomWordsGenerator } from "@sps/shared-utils";
import { useMemo } from "react";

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
      className: props.data?.className || "",
      adminTitle:
        props.data?.adminTitle || randomWordsGenerator({ type: "title" }),
      slug: props.data?.slug || randomWordsGenerator({ type: "slug" }),
      text: props.data?.text || "",
      embedding: props.data?.embedding || Array.from({ length: 768 }, () => 0),
      chunkIndex: props.data?.chunkIndex || 0,
      tokenEstimate: props.data?.tokenEstimate || 0,
      contentHash: props.data?.contentHash || "",
      metadata: props.data?.metadata || {},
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
        id: "sources-to-chunks",
        title: "Sources",
        render: props.sourcesToChunks,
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
  }, [props.sourcesToChunks]);

  return (
    <ParentAdminForm<IModel, typeof variant>
      {...props}
      isServer={false}
      module="knowledge"
      form={form}
      id={props.data?.id}
      onSubmit={onSubmit}
      variant={props.variant}
      name="chunk"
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
          type="textarea"
          rows={8}
          label="Text"
          name="text"
          form={form}
          placeholder="Type chunk text"
        />

        <FormField
          ui="shadcn"
          type="number"
          label="Chunk Index"
          name="chunkIndex"
          form={form}
          placeholder="Type chunk index"
        />

        <FormField
          ui="shadcn"
          type="number"
          label="Token Estimate"
          name="tokenEstimate"
          form={form}
          placeholder="Type token estimate"
        />

        <FormField
          ui="shadcn"
          type="text"
          label="Content Hash"
          name="contentHash"
          form={form}
          placeholder="Type content hash"
        />

        <FormField
          ui="shadcn"
          type="text"
          name="className"
          label="Class Name"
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
    </ParentAdminForm>
  );
}
