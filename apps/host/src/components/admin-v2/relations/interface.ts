import type { IReadOnlyTableQueryProps } from "@sps/shared-frontend-components/singlepage/admin-v2/table/read-only";

export interface IRelationEntity {
  module: string;
  name: string;
  kind: "model" | "relation";
}

export interface IRelationField extends IRelationEntity {
  column: string;
  label: string;
  many?: boolean;
  discriminator?: { column: string; value: string };
}

export interface IRelationSource extends IRelationEntity {
  roleColumn?: "role" | "variant";
  fields: readonly IRelationField[];
  title: string;
}

export interface IRelationView {
  id: string;
  title: string;
  source: IRelationSource;
  field: IRelationField;
  outgoing: boolean;
}

export type UseRelationRecords = (props: IReadOnlyTableQueryProps) => {
  status: "pending" | "error" | "success";
  data?: { id: string }[];
};
