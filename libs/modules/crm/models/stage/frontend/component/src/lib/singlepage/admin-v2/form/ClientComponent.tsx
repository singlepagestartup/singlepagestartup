"use client";

import { api, Provider } from "@sps/crm/models/stage/sdk/client";
import { insertSchema, route } from "@sps/crm/models/stage/sdk/model";
import { SchemaForm } from "@sps/shared-frontend-components/singlepage/admin-v2/form/schema";
import type { IComponentProps } from "./interface";

export function Component({ data, language }: IComponentProps) {
  return (
    <SchemaForm
      data={data}
      language={language}
      module="crm"
      name="stage"
      type="model"
      api={api}
      Provider={Provider}
      schema={insertSchema}
      invalidateOnSave={[route]}
    />
  );
}
