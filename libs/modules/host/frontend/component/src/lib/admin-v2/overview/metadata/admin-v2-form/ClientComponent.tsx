"use client";

import { Component as PageSeoPreview } from "@sps/host/models/page/frontend/component";
import { Component as ParentComponent } from "@sps/host/models/metadata/frontend/component";
import { Component as PagesToMetadata } from "@sps/host/relations/pages-to-metadata/frontend/component";
import { Component as File } from "@sps/file-storage/models/file/frontend/component";
import { Component as MetadataToFiles } from "@sps/host/relations/metadata-to-file-storage-module-files/frontend/component";
import { IComponentProps } from "./interface";
import { Component as Metadata } from "../";
import { Component as Page } from "../../page";

export function Component(props: IComponentProps) {
  return (
    <ParentComponent
      language={props.language}
      isServer={false}
      data={props.data}
      variant="admin-v2-form"
      preview={({ control, metadataId }) => (
        <PageSeoPreview
          language={props.language}
          isServer={false}
          variant="seo-preview"
          control={control}
          metadataId={metadataId}
        />
      )}
      metadataToFileStorageModuleFiles={({ data }) =>
        data ? (
          <MetadataToFiles
            language={props.language}
            isServer={false}
            variant="admin-v2-table"
            rightModelAdminFormLabel="File"
            rightModelAdminForm={({ data }) => (
              <File
                language={props.language}
                isServer={false}
                variant="admin-v2-form"
                data={
                  data?.fileStorageModuleFileId
                    ? ({ id: data.fileStorageModuleFileId } as any)
                    : undefined
                }
              />
            )}
            apiProps={{
              params: {
                filters: {
                  and: [{ column: "metadataId", method: "eq", value: data.id }],
                },
              },
            }}
          />
        ) : null
      }
      pagesToMetadata={({ data }) => {
        if (!data) {
          return;
        }

        return (
          <PagesToMetadata
            language={props.language}
            isServer={false}
            variant="admin-v2-table"
            leftModelAdminFormLabel="Page"
            rightModelAdminFormLabel="Metadata"
            leftModelAdminForm={({ data }) => {
              if (!data) {
                return;
              }

              return (
                <Page
                  language={props.language}
                  isServer={false}
                  variant="admin-v2-form"
                  data={{ id: data.pageId } as any}
                />
              );
            }}
            rightModelAdminForm={({ data }) => {
              if (!data) {
                return;
              }

              return (
                <Metadata
                  language={props.language}
                  isServer={false}
                  variant="admin-v2-form"
                  data={{ id: data.metadataId } as any}
                />
              );
            }}
            apiProps={{
              params: {
                filters: {
                  and: [
                    {
                      column: "metadataId",
                      method: "eq",
                      value: data.id,
                    },
                  ],
                },
              },
            }}
          />
        );
      }}
    />
  );
}
