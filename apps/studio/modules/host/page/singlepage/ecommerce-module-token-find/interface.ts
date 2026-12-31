export const variant = "ecommerce-module-token-find" as const;
export interface IComponentProps {
  variant?: typeof variant;
  language?: "en" | "ru";
  multipleOffers?: boolean;
  empty?: boolean;
  unavailable?: boolean;
  state?: "ready" | "loading" | "error";
  longValues?: boolean;
}
export interface IComponentPropsExtended extends IComponentProps {}
