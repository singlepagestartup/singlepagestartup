"use client";

import { AdminV2FileForm } from "@sps/file-storage/frontend/component";
import { api as fileStorageModuleFileApi } from "@sps/file-storage/models/file/sdk/client";
import { Component as AdminForm } from "@sps/shared-frontend-components/singlepage/admin-v2/form/Component";

interface ILinkedFileProps {
  id: string;
  language: string;
  readOnly?: boolean;
}

export function LinkedFile({ id, language, readOnly }: ILinkedFileProps) {
  return readOnly ? (
    <FileReference id={id} language={language} />
  ) : (
    <PublicLinkedFile id={id} language={language} />
  );
}

function PublicLinkedFile({ id, language }: ILinkedFileProps) {
  const files = fileStorageModuleFileApi.find({
    params: {
      filters: { and: [{ column: "id", method: "eq", value: id }] },
      limit: 1,
    },
  });

  if (files.status === "error")
    return <p role="alert">Couldn’t load the file.</p>;

  const file = files.data?.find((record) => record.id === id);
  if (file) {
    return (
      <AdminV2FileForm
        language={language}
        isServer={false}
        variant="admin-v2-form"
        data={file}
      />
    );
  }

  return <FileReference id={id} language={language} />;
}

function FileReference({ id, language }: ILinkedFileProps) {
  return (
    <AdminForm
      module="file-storage"
      name="file"
      type="model"
      id={id}
      language={language}
      isServer={false}
      variant="admin-v2-form"
    >
      <p className="text-sm text-muted-foreground">
        File metadata is unavailable in this view.
      </p>
    </AdminForm>
  );
}
