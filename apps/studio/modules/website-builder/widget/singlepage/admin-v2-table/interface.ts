import type { IRecordTableControls } from "../../../../shared/record-table";

export type JsonValue =
  null | string | number | boolean | JsonValue[] | { [key: string]: JsonValue };

export interface IRecord {
  title: JsonValue | null;
  subtitle: JsonValue | null;
  description: JsonValue | null;
  anchor: string | null;
  className: string | null;
  id: string;
  createdAt: string;
  updatedAt: string;
  variant: string;
  adminTitle: string;
  slug: string;
  deletedAt: string | null;
}

export const variant = "admin-v2-table";

export interface IProps extends IRecordTableControls {
  variant?: "admin-v2-table";
}

type IVariantInputs = NonNullable<IProps>;

export interface IComponentProps extends Omit<IVariantInputs, "variant"> {
  variant?: "admin-v2-table";
}

export interface IComponentPropsExtended extends IComponentProps {}
