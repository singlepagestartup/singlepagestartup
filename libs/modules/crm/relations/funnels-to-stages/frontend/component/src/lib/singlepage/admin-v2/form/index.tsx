"use client";

import { api, Provider } from "@sps/crm/relations/funnels-to-stages/sdk/client";
import {
  insertSchema,
  route,
  variants,
} from "@sps/crm/relations/funnels-to-stages/sdk/model";
import { SchemaForm } from "@sps/shared-frontend-components/singlepage/admin-v2/form/schema";
import { Component as CrmFunnel } from "@sps/crm/models/funnel/frontend/component/src/lib/startup/admin-v2/select-input/client";
import { Component as CrmStage } from "@sps/crm/models/stage/frontend/component/src/lib/startup/admin-v2/select-input/client";
import type { IComponentProps } from "./interface";

export function Component(props: IComponentProps) {
  return (
    <SchemaForm
      module="crm"
      name="funnels-to-stages"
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
        if (name === "funnelId") {
          return (
            <CrmFunnel
              language={props.language}
              isServer={false}
              variant="admin-v2-select-input"
              formFieldName={name}
              form={form}
            />
          );
        }
        if (name === "stageId") {
          return (
            <CrmStage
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
