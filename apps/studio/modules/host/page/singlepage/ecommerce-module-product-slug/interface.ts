export const variant = "ecommerce-module-product-slug";

export interface IComponentVariantProps {
  productSlug?: string;
  language?: "en" | "ru";
  multipleOffers?: boolean;
  empty?: boolean;
  unavailable?: boolean;
  state?: "ready" | "loading" | "error";
  longValues?: boolean;
  variant?: "ecommerce-module-product-slug";
}

type IVariantInputs = NonNullable<IComponentVariantProps>;

export interface IComponentProps extends Omit<IVariantInputs, "variant"> {
  variant?: "ecommerce-module-product-slug";
}

export interface IComponentPropsExtended extends IComponentProps {}
