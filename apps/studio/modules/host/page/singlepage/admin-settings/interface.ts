export const variant = "admin-settings";

export interface IComponentVariantProps {
  variant?: "admin-settings";
  language?: "en" | "ru";
  logState?: "events" | "empty" | "unavailable" | "expired";
  scanState?: "complete" | "running" | "failed" | "baseline";
}

type IVariantInputs = NonNullable<IComponentVariantProps>;

export interface IComponentProps extends Omit<IVariantInputs, "variant"> {
  variant?: "admin-settings";
}

export interface IComponentPropsExtended extends IComponentProps {
  children: React.ReactNode;
}
