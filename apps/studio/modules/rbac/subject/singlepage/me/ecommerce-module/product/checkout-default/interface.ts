export const variant = "me-ecommerce-module-product-checkout-default" as const;

export type Provider = "cloudpayments" | "paykeeper" | "stripe";
interface ICartState {
  open: boolean;
  containsDeposit: boolean;
}
export interface IComponentProps {
  variant?: typeof variant;
  language?: "en" | "ru";
  formId?: string;
  methods: readonly Provider[];
  seller: string;
  accountName: string;
  total: string;
  ready: boolean;
  cart?: ICartState & { onChange: (next: ICartState) => void };
}
export interface IComponentPropsExtended extends IComponentProps {}
