import type { IModel } from "@sps/rbac/relations/subjects-to-file-storage-module-files/sdk/model";
import type { IReadOnlyTableNavigation } from "@sps/shared-frontend-components/singlepage/admin-v2/table/interface";
import type { ISpsComponentBase } from "@sps/ui-adapter";

export const variant = "find" as const;

export interface IComponentProps
  extends ISpsComponentBase,
    IReadOnlyTableNavigation<IModel> {
  variant: typeof variant;
  isServer: false;
  show?: "file" | "subject";
  apiProps: {
    params: {
      filters: {
        and: [
          {
            column: "subjectId" | "fileStorageModuleFileId";
            method: "eq";
            value: string;
          },
        ];
      };
    };
  };
}

export interface ISubjectFilesProps extends IReadOnlyTableNavigation<IModel> {
  subjectId: string;
  language: string;
}
