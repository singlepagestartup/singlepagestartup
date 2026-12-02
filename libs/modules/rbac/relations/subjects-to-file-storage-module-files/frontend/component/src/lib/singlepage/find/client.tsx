"use client";

import { useMemo } from "react";
import { api as fileApi } from "@sps/file-storage/models/file/sdk/client";
import { api } from "@sps/rbac/relations/subjects-to-file-storage-module-files/sdk/client";
import type { IModel } from "@sps/rbac/relations/subjects-to-file-storage-module-files/sdk/model";
import {
  ReadOnlyTable,
  type IReadOnlyTableColumn,
  type IReadOnlyTableQueryProps,
} from "@sps/shared-frontend-components/singlepage/admin-v2/table/read-only";

import type { IComponentProps } from "./interface";

interface IOwnedFile extends IModel {
  fileTitle?: string;
  mimeType?: string | null;
}

const columns: IReadOnlyTableColumn<IOwnedFile>[] = [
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
  { label: "Role", cell: (row) => row.variant },
];

function useFileOwnership(props: IReadOnlyTableQueryProps) {
  const query = api.find(props);
  const ownership = query.status === "success" ? query.data : undefined;
  const fileIds =
    ownership
      ?.slice(0, Number(props.params?.limit) - 1)
      .map((row) => row.fileStorageModuleFileId) ?? [];
  const files = fileApi.find({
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

export function Component({ apiProps, language }: IComponentProps) {
  return (
    <ReadOnlyTable
      module="rbac"
      name="subjects-to-file-storage-module-files"
      type="relation"
      language={language}
      isServer={false}
      useRecords={useFileOwnership}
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
        { column: "fileStorageModuleFileId", match: "uuid" },
        { column: "variant", match: "text" },
      ]}
      title="Owned files"
      columns={columns}
    />
  );
}
