import type { IModel } from "@sps/rbac/relations/subjects-to-executions/sdk/model";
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
  executionHref?: (id: string) => string;
  show: "execution" | "subject";
  apiProps: {
    params: {
      filters: {
        and: [
          { column: "executionId" | "subjectId"; method: "eq"; value: string },
        ];
      };
    };
  };
}

export interface ISubjectExecutionsProps extends IReadOnlyTableNavigation<IModel> {
  subjectId: string;
  executionHref?: (id: string) => string;
  language: string;
}

export interface IScopedTableProps extends ISpsComponentBase {
  variant: typeof variant;
  isServer: false;
  relationTable: IScopedRelationTable;
}

export type IComponentProps = IStandaloneTableProps | IScopedTableProps;
