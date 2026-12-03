"use client";

import { IComponentPropsExtended, variant, IModel } from "./interface";
import { api } from "@sps/social/models/attribute/sdk/client";
import { useForm } from "react-hook-form";
import { FormField } from "@sps/ui-adapter";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { variants, insertSchema } from "@sps/social/models/attribute/sdk/model";
import { Component as ParentAdminForm } from "@sps/shared-frontend-components/singlepage/admin-v2/form/Component";
import { Component as AgregatedInput } from "@sps/shared-frontend-components/singlepage/admin-v2/agregated-input/Component";
import { internationalization } from "@sps/shared-configuration";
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

  const form = useForm({
    resolver: zodResolver(insertSchema),
    defaultValues: {
      variant: props.data?.variant || "default",
      boolean: props.data?.boolean || null,
      date: props.data?.date ? new Date(props.data.date) : null,
      datetime: props.data?.datetime ? new Date(props.data.datetime) : null,
      number: props.data?.number || null,
      string: props.data?.string ?? {},
      adminTitle:
        props.data?.adminTitle ||
        randomWordsGenerator({
          type: "title",
        }),
      slug:
        props.data?.slug ||
        randomWordsGenerator({
          type: "slug",
        }),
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
        id: "attribute-keys-to-attributes",
        title: "Attribute keys",
        render: props.attributeKeysToAttributes,
      },
      {
        id: "profiles-to-attributes",
        title: "Profiles",
        render: props.profilesToAttributes,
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
  }, [props.attributeKeysToAttributes, props.profilesToAttributes]);

  return (
    <ParentAdminForm<IModel, typeof variant>
      {...props}
      isServer={false}
      module="social"
      form={form}
      id={props.data?.id}
      onSubmit={onSubmit}
      variant={props.variant}
      name="attribute"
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
          label="Admin title"
          form={form}
          placeholder="Type admin title"
        />

        <AgregatedInput title="String">
          {internationalization.languages.map((language) => {
            return (
              <FormField
                key={language.code}
                ui="shadcn"
                type="text"
                name={`string.${language.code}`}
                label={language.title}
                form={form}
                placeholder="Type string value"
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
          name="number"
          label="Number"
          form={form}
          placeholder="Type number"
        />

        <FormField
          ui="shadcn"
          type="datetime"
          name="datetime"
          label="Datetime"
          form={form}
          placeholder="Select datetime"
        />

        <FormField
          ui="shadcn"
          type="date"
          name="date"
          label="Date"
          form={form}
          placeholder="Select date"
        />

        <FormField
          ui="shadcn"
          type="checkbox"
          name="boolean"
          label="Boolean"
          form={form}
          placeholder="Select boolean"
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
