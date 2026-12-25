"use client";

import { useMemo } from "react";
import { api as fileStorageModuleFileApi } from "@sps/file-storage/models/file/sdk/client";
import {
  api,
  Provider,
} from "@sps/rbac/relations/subjects-to-file-storage-module-files/sdk/client";
import { route } from "@sps/rbac/relations/subjects-to-file-storage-module-files/sdk/model";
import type { IModel } from "@sps/rbac/relations/subjects-to-file-storage-module-files/sdk/model";
import {
  ReadOnlyTable,
  type IReadOnlyTableColumn,
  type IReadOnlyTableQueryProps,
} from "@sps/shared-frontend-components/singlepage/admin-v2/table/read-only";

import type { IComponentProps, IStandaloneTableProps } from "./interface";
import { editableRelationTable } from "@sps/shared-frontend-components/singlepage/admin-v2/table/relations";

interface IOwnedFile extends IModel {
  fileTitle?: string;
  mimeType?: string | null;
}

const roleColumn: IReadOnlyTableColumn<IModel> = {
  label: "Role",
  cell: (row) => row.variant,
};
const fileColumns: IReadOnlyTableColumn<IOwnedFile>[] = [
  {
    label: "File",
    cell: (row) => (
      <div>
        {row.fileTitle}
        <code className="block text-xs">{row.fileStorageModuleFileId}</code>
      </div>
    ),
  },
  { label: "Media type", cell: (row) => row.mimeType ?? "—" },
  roleColumn,
];
const subjectColumns: IReadOnlyTableColumn<IModel>[] = [
  { label: "Subject ID", cell: (row) => <code>{row.subjectId}</code> },
  roleColumn,
];

function useFileOwnership(props: IReadOnlyTableQueryProps) {
  const query = api.find(props);
  const ownership = query.status === "success" ? query.data : undefined;
  const fileIds =
    props.params.deleted === "only"
      ? []
      : (ownership
          ?.slice(0, Number(props.params?.limit) - 1)
          .map((row) => row.fileStorageModuleFileId) ?? []);
  const files = fileStorageModuleFileApi.find({
    params: {
      filters: { and: [{ column: "id", method: "inArray", value: fileIds }] },
      limit: fileIds.length,
    },
    reactQueryOptions: {
      enabled: props.reactQueryOptions?.enabled !== false && fileIds.length > 0,
    },
  });
  const visibleFiles = files.isSuccess ? files.data : undefined;
  const data = useMemo(() => {
    const byId = new Map(visibleFiles?.map((file) => [file.id, file]));
    return ownership?.map((row) => {
      const file = byId.get(row.fileStorageModuleFileId);
      return { ...row, fileTitle: file?.adminTitle, mimeType: file?.mimeType };
    });
  }, [ownership, visibleFiles]);
  return { data, status: query.status };
}

function StandaloneTable({
  apiProps,
  language,
  isServer,
  variant: _variant,
  show = "file",
  ...navigation
}: IStandaloneTableProps) {
  const componentKey = apiProps.params.filters.and[0].value;
  const showSubject = show === "subject";
  return (
    <ReadOnlyTable
      key={componentKey + ":" + show}
      module="rbac"
      name="subjects-to-file-storage-module-files"
      type="relation"
      language={language}
      isServer={isServer}
      useRecords={showSubject ? api.find : useFileOwnership}
      records={api.find.adminRecords}
      {...navigation}
      apiProps={{
        params: {
          ...apiProps.params,
          orderBy: {
            and: [
              { column: "createdAt", method: "desc" },
              { column: "id", method: "desc" },
            ],
          },
        },
      }}
      searchableFields={[
        { column: "id", match: "uuid" },
        { column: "subjectId", match: "uuid" },
        { column: "fileStorageModuleFileId", match: "uuid" },
        { column: "variant", match: "text" },
      ]}
      title={showSubject ? "Subjects" : "Files"}
      columns={showSubject ? subjectColumns : fileColumns}
    />
  );
}

const { Table: ScopedTable } = editableRelationTable(
  api.find,
  api.delete,
  route,
  Provider,
);

export function Component(props: IComponentProps) {
  if (props.relationTable) {
    return <ScopedTable {...props.relationTable} />;
  }
  return <StandaloneTable {...props} />;
}
