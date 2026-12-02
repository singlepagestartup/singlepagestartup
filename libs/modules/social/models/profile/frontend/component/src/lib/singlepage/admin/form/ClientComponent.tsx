"use client";

import { IComponentPropsExtended, variant, IModel } from "./interface";
import { api } from "@sps/social/models/profile/sdk/client";
import { MetadataField } from "@sps/shared-frontend-components/singlepage/admin/metadata-editor/field";
import { useRef } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  variants,
  insertSchema,
  resolveMcpServerConfiguration,
} from "@sps/social/models/profile/sdk/model";
import { FormField } from "@sps/ui-adapter";
import { Component as ParentAdminForm } from "@sps/shared-frontend-components/singlepage/admin/form/Component";
import { Component as AgregatedInput } from "@sps/shared-frontend-components/singlepage/admin/agregated-input/Component";
import { internationalization } from "@sps/shared-configuration";
import { useGetAdminFormState } from "@sps/shared-frontend-client-hooks";
import { randomWordsGenerator } from "@sps/shared-utils";
import { normalizeLocalizedPlainTextFields } from "../../plain-text";
import { AllowedMcpServersField } from "../../admin-v2/form/AllowedMcpServersField";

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
      title: props.data?.title ?? {},
      subtitle: props.data?.subtitle ?? {},
      description: normalizeLocalizedPlainTextFields(props.data?.description),
      allowedMcpServerIds: resolveMcpServerConfiguration(
        props.data?.allowedMcpServerIds ?? [],
      ).supported.map((descriptor) => descriptor.id),
      variant: props.data?.variant || "default",
      className: props.data?.className || "",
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
      module="social"
      form={form}
      id={props.data?.id}
      onSubmit={onSubmit}
      variant={props.variant}
      name="profile"
      status={status}
    >
      <div className="flex flex-col gap-6">
        <MetadataField form={form} />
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
                type="text"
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
                type="textarea"
                rows={8}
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
          placeholder="Type title"
          options={variants.map((variant) => [variant, variant])}
        />
        <AllowedMcpServersField
          control={form.control}
          storedIdentifiers={props.data?.allowedMcpServerIds}
        />

        {props.profilesToBlogModuleArticles?.({
          language: props.language,
          data: props.data,
          isServer: false,
        })}
        {props.profilesToSkills
          ? props.profilesToSkills({
              language: props.language,
              data: props.data,
              isServer: props.isServer,
            })
          : null}
        {props.profilesToWebsiteBuilderModuleWidgets
          ? props.profilesToWebsiteBuilderModuleWidgets({
              language: props.language,
              data: props.data,
              isServer: props.isServer,
            })
          : null}
        {props.profilesToFileStorageModuleFiles
          ? props.profilesToFileStorageModuleFiles({
              language: props.language,
              data: props.data,
              isServer: props.isServer,
            })
          : null}
        {props.profilesToAttributes
          ? props.profilesToAttributes({
              language: props.language,
              data: props.data,
              isServer: props.isServer,
            })
          : null}
        {props.profilesToMessages
          ? props.profilesToMessages({
              language: props.language,
              data: props.data,
              isServer: props.isServer,
            })
          : null}
        {props.profilesToChats
          ? props.profilesToChats({
              language: props.language,
              data: props.data,
              isServer: props.isServer,
            })
          : null}
        {props.profilesToActions
          ? props.profilesToActions({
              language: props.language,
              data: props.data,
              isServer: props.isServer,
            })
          : null}
        {props.profilesToEcommerceModuleProducts
          ? props.profilesToEcommerceModuleProducts({
              language: props.language,
              data: props.data,
              isServer: props.isServer,
            })
          : null}
      </div>
    </ParentAdminForm>
  );
}
