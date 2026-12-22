"use client";

import { api, Provider } from "@sps/crm/models/stage/sdk/client";
import { route } from "@sps/crm/models/stage/sdk/model";
import { EditableTable } from "@sps/shared-frontend-components/singlepage/admin-v2/table/editable";
import { ScopedRelationTable } from "@sps/shared-frontend-components/singlepage/admin-v2/table/relations";
import { Component as Stage } from "@sps/crm/models/stage/frontend/component";
import { useCallback } from "react";
import { columns, searchableFields } from "../fields";
import type { IComponentProps } from "./interface";

export function Component({
  adminForm,
  language,
  relationTable,
}: IComponentProps) {
  const defaultForm = useCallback(
    ({ data }: { data?: { id: string } }) => (
      <Stage
        variant="admin-v2-form"
        data={data}
        language={language}
        isServer={false}
      />
    ),
    [language],
  );
  if (relationTable)
    return (
      <Provider>
        <ScopedRelationTable
          {...relationTable}
          useRecords={api.find}
          useDelete={api.delete}
        />
      </Provider>
    );
  return (
    <Provider>
      <EditableTable
        language={language}
        module="crm"
        name="stage"
        type="model"
        isServer={false}
        columns={columns}
        searchableFields={searchableFields}
        useRecords={api.find}
        adminForm={adminForm ?? defaultForm}
        useDelete={api.delete}
        route={route}
        apiProps={{
          params: { orderBy: { and: [{ column: "id", method: "asc" }] } },
        }}
      />
    </Provider>
  );
}
