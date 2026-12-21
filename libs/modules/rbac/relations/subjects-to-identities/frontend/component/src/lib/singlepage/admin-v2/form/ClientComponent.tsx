"use client";

import { IComponentPropsExtended, variant, IModel } from "./interface";
import {
  adminRecordsRoute,
  variants,
  providerIdentityRelationVariants,
  insertSchema,
} from "@sps/rbac/relations/subjects-to-identities/sdk/model";
import {
  api,
  queryClient,
} from "@sps/rbac/relations/subjects-to-identities/sdk/client";
import { useForm } from "react-hook-form";
import { FormField } from "@sps/ui-adapter";
import { Input } from "@sps/shared-ui-shadcn";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { Component as ParentAdminForm } from "@sps/shared-frontend-components/singlepage/admin-v2/form/Component";
import { Component as SubjectSelectInput } from "@sps/rbac/models/subject/frontend/component/admin-v2-select-input";
import { Component as IdentitySelectInput } from "@sps/rbac/models/identity/frontend/component/admin-v2-select-input";
import { invalidateRouteQueries } from "@sps/shared-frontend-client-api";
import { useGetAdminFormState } from "@sps/shared-frontend-client-hooks";

const formSchema = insertSchema.pick({
  subjectId: true,
  identityId: true,
  variant: true,
  orderIndex: true,
  className: true,
});

export function Component(props: IComponentPropsExtended) {
  const reactQueryOptions = {
    onSuccess: () => invalidateRouteQueries(queryClient, adminRecordsRoute),
  };
  const updateEntity = api.update({
    id: props.data?.id ?? "",
    reactQueryOptions,
  });
  const createEntity = api.create({ reactQueryOptions });

  const { status } = useGetAdminFormState({
    updateEntity,
    createEntity,
  });

  const form = useForm<z.infer<typeof formSchema>>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      variant: props.data?.variant || "default",
      orderIndex: props.data?.orderIndex || 0,
      className: props.data?.className || "",
      subjectId: props.data?.subjectId ?? props.subjectId ?? "",
      identityId: props.data?.identityId ?? props.identityId ?? "",
    },
  });

  async function onSubmit(data: z.infer<typeof formSchema>) {
    if (props.data?.id) {
      updateEntity.mutate({ id: props.data?.id, data });
      return;
    }

    createEntity.mutate({
      data,
    });
  }

  return (
    <ParentAdminForm<IModel, typeof variant>
      {...props}
      isServer={false}
      module="rbac"
      form={form}
      id={props.data?.id}
      onSubmit={onSubmit}
      variant={props.variant}
      name="subjects-to-identities"
      type="relation"
      status={status}
    >
      <div className="flex flex-col gap-6">
        <FormField
          ui="shadcn"
          type="number"
          label="Order index"
          name="orderIndex"
          form={form}
          placeholder="Order index"
        />

        <FormField
          ui="shadcn"
          type="text"
          label="Class name"
          name="className"
          form={form}
          placeholder="Class name"
        />

        <FormField
          ui="shadcn"
          type="select"
          label="Variant"
          name="variant"
          form={form}
          placeholder="Select variant"
          options={variants
            .filter(
              (value) =>
                !providerIdentityRelationVariants.some(
                  (protectedVariant) => protectedVariant === value,
                ) || value === props.data?.variant,
            )
            .map((value) => [value, value])}
        />

        {!props.data?.id && props.subjectId ? (
          <label className="grid gap-2 text-sm">
            <span>Subject ID</span>
            <Input readOnly {...form.register("subjectId")} />
          </label>
        ) : (
          <SubjectSelectInput
            language={props.language}
            isServer={false}
            variant="admin-v2-select-input"
            formFieldName="subjectId"
            form={form}
          />
        )}

        {!props.data?.id && props.identityId ? (
          <label className="grid gap-2 text-sm">
            <span>Identity ID</span>
            <Input readOnly {...form.register("identityId")} />
          </label>
        ) : (
          <IdentitySelectInput
            language={props.language}
            isServer={false}
            variant="admin-v2-select-input"
            formFieldName="identityId"
            form={form}
          />
        )}
      </div>
    </ParentAdminForm>
  );
}
