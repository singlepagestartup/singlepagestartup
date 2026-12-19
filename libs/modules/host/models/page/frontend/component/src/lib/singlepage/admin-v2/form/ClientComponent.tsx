"use client";

import { IComponentPropsExtended, variant, IModel } from "./interface";
import { api } from "@sps/host/models/page/sdk/client";
import { pageRedirectError, randomWordsGenerator } from "@sps/shared-utils";
import { internationalization } from "@sps/shared-configuration";
import { useForm, useFormState } from "react-hook-form";
import { FormField } from "@sps/ui-adapter";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { insertSchema } from "@sps/host/models/page/sdk/model";
import { Component as ParentAdminForm } from "@sps/shared-frontend-components/singlepage/admin-v2/form/Component";
import { useGetAdminFormState } from "@sps/shared-frontend-client-hooks";
import { useRef, useMemo, useState } from "react";
import { editablePageMetadata, SeoTab } from "./SeoTab";

const formSchema = insertSchema.superRefine((page, context) => {
  const error = pageRedirectError(
    { ...page, url: page.url ?? "/" },
    internationalization.languages.map(({ code }) => code),
  );
  if (error)
    context.addIssue({ code: "custom", path: ["metadata"], message: error });
});

export function Component(props: IComponentPropsExtended) {
  const expectedMetadata = useRef(props.data?.metadata || {});
  const [createdId, setCreatedId] = useState<string>();
  const createdPage = api.findById({
    id: createdId ?? "",
    reactQueryOptions: { enabled: Boolean(createdId) },
  });
  const page = props.data ?? createdPage.data;
  const pageId = props.data?.id ?? createdId;
  const updateEntity = api.update();
  const createEntity = api.create();

  const { status: mutationStatus } = useGetAdminFormState({
    updateEntity,
    createEntity,
  });

  const form = useForm<z.infer<typeof insertSchema>>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      metadata: editablePageMetadata(props.data?.metadata ?? {}),
      description: props.data?.description || "",
      title: props.data?.title || "",
      url: props.data?.url || "/",
      slug: props.data?.slug || randomWordsGenerator({ type: "slug" }),
      variant: props.data?.variant ?? "default",
      className: props.data?.className || "",
    },
  });
  const { isDirty, errors } = useFormState({ control: form.control });
  const saveError = updateEntity.error ?? createEntity.error;
  const status =
    updateEntity.isPending || createEntity.isPending
      ? "pending"
      : saveError
        ? "error"
        : isDirty && mutationStatus === "success"
          ? "idle"
          : mutationStatus;

  function markSaved(record: IModel) {
    expectedMetadata.current = record.metadata;
    form.reset({
      metadata: editablePageMetadata(record.metadata),
      title: record.title,
      description: record.description ?? "",
      className: record.className ?? "",
      url: record.url,
      slug: record.slug,
      variant: record.variant,
    });
  }

  async function onSubmit(data: z.infer<typeof insertSchema>) {
    if (pageId) {
      updateEntity.mutate(
        {
          id: pageId,
          data: { ...data, _expectedMetadata: expectedMetadata.current },
        },
        {
          onSuccess: markSaved,
        },
      );
      return;
    }

    createEntity.mutate(
      { data },
      {
        onSuccess: (record) => {
          markSaved(record);
          setCreatedId(record.id);
        },
      },
    );
  }

  const relationSections = useMemo(() => {
    return [
      {
        id: "pages-to-layouts",
        title: "Layouts",
        render: props.pagesToLayouts,
      },
      {
        id: "pages-to-metadata",
        title: "Metadata",
        render: props.pagesToMetadata,
      },
      {
        id: "pages-to-widgets",
        title: "Widgets",
        render: props.pagesToWidgets,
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
  }, [props.pagesToLayouts, props.pagesToMetadata, props.pagesToWidgets]);

  return (
    <ParentAdminForm<IModel, typeof variant>
      {...props}
      isServer={false}
      module="host"
      form={form}
      id={pageId}
      data={page}
      onSubmit={onSubmit}
      variant={props.variant}
      name="page"
      formSections={[
        {
          id: "seo",
          title: "SEO",
          content: (
            <SeoTab
              form={form}
              page={page}
              language={props.language}
              busy={status === "pending"}
            />
          ),
        },
      ]}
      footerStatus={
        <div className="min-w-0 flex-1 text-sm" aria-live="polite">
          {Object.keys(errors).length > 0 ? (
            <p role="alert" className="break-words text-destructive">
              {errors.metadata
                ? "Correct the metadata in the SEO tab."
                : "Check the form fields."}
            </p>
          ) : saveError ? (
            <p role="alert" className="break-words text-destructive">
              Could not save. {saveError.message}
            </p>
          ) : status === "success" ? (
            <p className="text-green-700">Changes saved</p>
          ) : isDirty ? (
            <p className="text-muted-foreground">Unsaved changes</p>
          ) : null}
        </div>
      }
      relationSections={relationSections.map((section) => ({
        id: section.id,
        title: section.title,
        content: section.render({
          language: props.language,
          data: page,
          isServer: false,
        }),
      }))}
      status={status}
    >
      <fieldset
        disabled={status === "pending"}
        className="flex min-w-0 flex-col gap-6"
      >
        <FormField
          ui="shadcn"
          type="text"
          name="description"
          label="Description"
          form={form}
        />
        <FormField
          ui="shadcn"
          type="text"
          name="title"
          label="Title"
          form={form}
          placeholder="Type title"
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
          type="text"
          name="url"
          label="Url"
          form={form}
          placeholder="Type url"
        />

        <FormField
          ui="shadcn"
          type="text"
          name="slug"
          label="Slug"
          form={form}
          placeholder="Type slug"
        />
      </fieldset>
    </ParentAdminForm>
  );
}
