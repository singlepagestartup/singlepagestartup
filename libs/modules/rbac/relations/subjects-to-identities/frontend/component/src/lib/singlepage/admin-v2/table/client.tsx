"use client";

import "client-only";
import {
  api,
  useAdminRecords,
} from "@sps/rbac/relations/subjects-to-identities/sdk/client";
import { PaginatedTable } from "@sps/shared-frontend-components/singlepage/admin-v2/table/paginated";
import type {
  IReadOnlyTableQueryProps,
  IReadOnlyTableSearchField,
} from "@sps/shared-frontend-components/singlepage/admin-v2/table/interface";
import { Component as ChildComponent } from "./Component";
import { Component as AdminForm } from "../form";
import type { IComponentProps } from "./interface";

const searchableFields = [
  { column: "id", match: "uuid" },
  { column: "variant", match: "text" },
  { column: "subjectId", match: "uuid" },
  { column: "identityId", match: "uuid" },
  { column: "ownerId", match: "uuid" },
  { column: "storeId", match: "uuid" },
] satisfies IReadOnlyTableSearchField[];

function useRecords(props: IReadOnlyTableQueryProps) {
  const options = {
    ...props.options,
    headers: {
      ...props.options?.headers,
      "Cache-Control": "no-store",
    },
  };
  const admin = useAdminRecords({
    params: props.params,
    options,
    reactQueryOptions: { retry: false },
  });
  const accessDenied =
    admin.status === "error" &&
    (admin.error as { status?: number } | null)?.status === 403;
  const login = api.find({
    params: props.params,
    options,
    reactQueryOptions: { enabled: accessDenied },
  });

  return accessDenied ? login : admin;
}

const renderCreateForm: NonNullable<IComponentProps["adminForm"]> = ({
  language,
}) => (
  <AdminForm language={language} isServer={false} variant="admin-v2-form" />
);

export function Component(props: IComponentProps) {
  return (
    <PaginatedTable
      module="rbac"
      name="subjects-to-identities"
      type="relation"
      language={props.language}
      isServer={false}
      className={props.className}
      apiProps={props.apiProps}
      searchableFields={searchableFields}
      useRecords={useRecords}
      adminForm={props.adminForm ?? renderCreateForm}
      renderRows={(rows) => (
        <ChildComponent
          language={props.language}
          isServer={false}
          variant={props.variant}
          data={rows}
          leftModelAdminForm={props.leftModelAdminForm}
          rightModelAdminForm={props.rightModelAdminForm}
          leftModelAdminFormLabel={props.leftModelAdminFormLabel}
          rightModelAdminFormLabel={props.rightModelAdminFormLabel}
        />
      )}
    />
  );
}
