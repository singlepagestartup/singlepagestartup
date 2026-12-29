export type JsonValue =
  null | string | number | boolean | JsonValue[] | { [key: string]: JsonValue };

export interface IRecord {
  id: string;
  createdAt: string;
  updatedAt: string;
  variant: string;
  amount: number | string;
  status: string;
  interval: string | null;
  type: string;
  checkoutProvider: string | null;
  checkoutCurrencyId: string | null;
  checkoutMetadata: JsonValue | null;
  checkoutDispatchState: string;
  checkoutDispatchStartedAt: string | null;
  deletedAt: string | null;
}

export const variant = "admin-v2-table";

export interface IProps {
  variant?: "admin-v2-table";
  empty?: boolean;
}

type IVariantInputs = NonNullable<IProps>;

export interface IComponentProps extends Omit<IVariantInputs, "variant"> {
  variant?: "admin-v2-table";
}

export interface IComponentPropsExtended extends IComponentProps {}
