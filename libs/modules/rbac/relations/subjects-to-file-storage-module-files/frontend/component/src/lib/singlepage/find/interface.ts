import type { IStandaloneTableProps as IAdminV2TableProps } from "../admin-v2/table/interface";

export const variant = "find" as const;

export interface IComponentProps extends Omit<IAdminV2TableProps, "variant"> {
  variant: typeof variant;
}

export type { ISubjectFilesProps } from "../admin-v2/table/interface";
