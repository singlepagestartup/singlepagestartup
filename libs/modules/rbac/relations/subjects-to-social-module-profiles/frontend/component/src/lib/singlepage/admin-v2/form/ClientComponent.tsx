"use client";

import { IComponentPropsExtended, variant, IModel } from "./interface";
import { api as subjectsToSocialModuleProfilesApi } from "@sps/rbac/relations/subjects-to-social-module-profiles/sdk/client";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  variants,
  insertSchema,
} from "@sps/rbac/relations/subjects-to-social-module-profiles/sdk/model";
import { FormField } from "@sps/ui-adapter";
import { Component as ParentAdminForm } from "@sps/shared-frontend-components/singlepage/admin-v2/form/Component";
import { Component as AgregatedInput } from "@sps/shared-frontend-components/singlepage/admin-v2/agregated-input/Component";
import { internationalization } from "@sps/shared-configuration";
import { useGetAdminFormState } from "@sps/shared-frontend-client-hooks";
import { Component as Subject } from "@sps/rbac/models/subject/frontend/component";
import { Component as SocialModuleProfile } from "@sps/social/models/profile/frontend/component";

export function Component(props: IComponentPropsExtended) {
  const updateEntity = subjectsToSocialModuleProfilesApi.update();
  const createEntity = subjectsToSocialModuleProfilesApi.create();

  const { status } = useGetAdminFormState({
    updateEntity,
    createEntity,
  });

  const form = useForm<z.infer<typeof insertSchema>>({
    resolver: zodResolver(insertSchema),
    defaultValues: {
      variant: props.data?.variant || "default",
      className: props.data?.className || "",
      orderIndex: props.data?.orderIndex || 0,
      subjectId: props.data?.subjectId || "",
      socialModuleProfileId: props.data?.socialModuleProfileId || "",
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

  return (
    <ParentAdminForm<IModel, typeof variant>
      {...props}
      isServer={false}
      module="rbac"
      form={form}
      id={props.data?.id}
      onSubmit={onSubmit}
      variant={props.variant}
      name="subjects-to-social-module-profiles"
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
          options={Array.from(
            new Set<string>([
              ...variants,
              ...(props.data?.variant ? [props.data.variant] : []),
            ]),
            (value) => [value, value],
          )}
        />

        <Subject
          language={props.language}
          isServer={false}
          variant="admin-v2-select-input"
          formFieldName="subjectId"
          form={form}
        />

        <SocialModuleProfile
          language={props.language}
          isServer={false}
          variant="admin-v2-select-input"
          formFieldName="socialModuleProfileId"
          form={form}
        />
      </div>
    </ParentAdminForm>
  );
}
