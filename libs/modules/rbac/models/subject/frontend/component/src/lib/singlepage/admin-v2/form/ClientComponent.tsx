"use client";

import { IComponentPropsExtended, variant, IModel } from "./interface";
import { api } from "@sps/rbac/models/subject/sdk/client";
import { useForm } from "react-hook-form";
import { FormField } from "@sps/ui-adapter";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { variants, insertSchema } from "@sps/rbac/models/subject/sdk/model";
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
      slug: props.data?.slug || randomWordsGenerator({ type: "slug" }),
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
        id: "rbac/subjects-to-identities/subjectId",
        title: "Identities",
        render: props.subjectsToIdentities,
      },
      {
        id: "rbac/subjects-to-identities/provider-associations",
        title: "Provider associations",
        render: props.providerIdentityRelations
          ? () => props.providerIdentityRelations
          : undefined,
      },
      {
        id: "subjects-to-roles",
        title: "Roles",
        render: props.subjectsToRoles,
      },
      {
        id: "subjects-to-ecommerce-module-products",
        title: "Products",
        render: props.subjectsToEcommerceModuleProducts,
      },
      {
        id: "subjects-to-ecommerce-module-orders",
        title: "Orders",
        render: props.subjectsToEcommerceModuleOrders,
      },
      {
        id: "subjects-to-notification-module-topics",
        title: "Topics",
        render: props.subjectsToNotificationModuleTopics,
      },
      {
        id: "subjects-to-billing-module-payment-intents",
        title: "Payment intents",
        render: props.subjectsToBillingModulePaymentIntents,
      },
      {
        id: "subjects-to-social-module-profiles",
        title: "Profiles",
        render: props.subjectsToSocialModuleProfiles,
      },
      {
        id: "subjects-to-blog-module-articles",
        title: "Articles",
        render: props.subjectsToBlogModuleArticles,
      },
      {
        id: "subjects-to-actions",
        title: "Actions",
        render: props.subjectsToActions,
      },
      {
        id: "subjects-to-billing-module-wallets",
        title: "Wallets",
        render: props.subjectsToBillingModuleWallets
          ? () => props.subjectsToBillingModuleWallets
          : undefined,
      },
      {
        id: "subjects-to-executions",
        title: "Executions",
        render: props.subjectsToExecutions
          ? () => props.subjectsToExecutions
          : undefined,
      },
      {
        id: "subjects-to-file-storage-module-files",
        title: "Files",
        render: props.subjectsToFileStorageModuleFiles
          ? () => props.subjectsToFileStorageModuleFiles
          : undefined,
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
    props.subjectsToBillingModuleWallets,
    props.subjectsToExecutions,
    props.subjectsToFileStorageModuleFiles,
    props.subjectsToIdentities,
    props.providerIdentityRelations,
    props.subjectsToRoles,
    props.subjectsToEcommerceModuleProducts,
    props.subjectsToEcommerceModuleOrders,
    props.subjectsToNotificationModuleTopics,
    props.subjectsToBillingModulePaymentIntents,
    props.subjectsToSocialModuleProfiles,
    props.subjectsToBlogModuleArticles,
    props.subjectsToActions,
  ]);

  return (
    <ParentAdminForm<IModel, typeof variant>
      {...props}
      isServer={false}
      module="rbac"
      form={form}
      id={props.data?.id}
      onSubmit={onSubmit}
      variant={props.variant}
      name="subject"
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
          label="Slug"
          name="slug"
          form={form}
          placeholder="Enter slug"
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
