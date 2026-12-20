"use client";

import {
  api,
  Provider,
} from "@sps/social/relations/profiles-to-knowledge-module-sources-to-threads/sdk/client";
import {
  insertSchema,
  route,
  variants,
} from "@sps/social/relations/profiles-to-knowledge-module-sources-to-threads/sdk/model";
import { SchemaForm } from "@sps/shared-frontend-components/singlepage/admin-v2/form/schema";
import { Component as SocialProfilesToKnowledgeModuleSources } from "@sps/social/relations/profiles-to-knowledge-module-sources/frontend/component/src/lib/startup/admin-v2/select-input/client";
import { Component as SocialThread } from "@sps/social/models/thread/frontend/component/src/lib/startup/admin-v2/select-input/client";
import type { IComponentProps } from "./interface";

export function Component(props: IComponentProps) {
  return (
    <SchemaForm
      module="social"
      name="profiles-to-knowledge-module-sources-to-threads"
      type="relation"
      language={props.language}
      api={api}
      Provider={Provider}
      schema={insertSchema}
      variants={variants}
      data={props.data}
      initialValues={props.data ? { ...props.data } : undefined}
      invalidateOnSave={[route]}
      renderField={({ name, form }) => {
        if (name === "profilesToKnowledgeModuleSourcesId") {
          return (
            <SocialProfilesToKnowledgeModuleSources
              language={props.language}
              isServer={false}
              variant="admin-v2-select-input"
              formFieldName={name}
              form={form}
            />
          );
        }
        if (name === "threadId") {
          return (
            <SocialThread
              language={props.language}
              isServer={false}
              variant="admin-v2-select-input"
              formFieldName={name}
              form={form}
            />
          );
        }
        return undefined;
      }}
    />
  );
}
