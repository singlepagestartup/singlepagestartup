import type { IRecordTableControls } from "../../../../shared/record-table";

export type JsonValue =
  null | string | number | boolean | JsonValue[] | { [key: string]: JsonValue };

export interface IRecord {
  metadata: JsonValue;
  id: string;
  className: string | null;
  createdAt: string;
  updatedAt: string;
  variant: string;
  adminTitle: string;
  slug: string;
  title: JsonValue | null;
  subtitle: JsonValue | null;
  description: JsonValue | null;
  deletedAt: string | null;
}

export const variant = "admin-v2-table";

export interface IProps extends IRecordTableControls {
  variant?: "admin-v2-table";
  placements?: boolean;
}

type IVariantInputs = NonNullable<IProps>;

export interface IComponentProps extends Omit<IVariantInputs, "variant"> {
  variant?: "admin-v2-table";
}

export interface IComponentPropsExtended extends IComponentProps {}
