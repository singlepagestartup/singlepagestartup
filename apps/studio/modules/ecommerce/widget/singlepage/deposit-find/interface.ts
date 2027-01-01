export const variant = "deposit-find" as const;

interface ICartState {
  open: boolean;
  containsDeposit: boolean;
}

export interface IComponentProps {
  cart?: ICartState & { onChange: (cart: ICartState) => void };
  variant?: typeof variant;
  language?: "en" | "ru";
  walletHref?: string;
  linkTarget?: "_self" | "_top";
  multipleOffers?: boolean;
  empty?: boolean;
  longValues?: boolean;
  unavailable?: boolean;
}

export interface IComponentPropsExtended extends IComponentProps {
  walletHref: string;
  linkTarget: "_self" | "_top";
}
