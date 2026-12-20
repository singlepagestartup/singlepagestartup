import type { IModel } from "@sps/rbac/relations/subjects-to-file-storage-module-files/sdk/model";
import type {
  IReadOnlyTableNavigation,
  IScopedRelationTable,
} from "@sps/shared-frontend-components/singlepage/admin-v2/table/interface";
import type { ISpsComponentBase } from "@sps/ui-adapter";

export const variant = "admin-v2-table" as const;

export interface IStandaloneTableProps
  extends ISpsComponentBase, IReadOnlyTableNavigation<IModel> {
  variant: typeof variant;
  isServer: false;
  relationTable?: never;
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

export interface IScopedTableProps extends ISpsComponentBase {
  variant: typeof variant;
  isServer: false;
  relationTable: IScopedRelationTable;
}

export type IComponentProps = IStandaloneTableProps | IScopedTableProps;
