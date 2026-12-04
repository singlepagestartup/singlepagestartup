export const variant = "token-find" as const;

export interface IComponentProps {
  variant?: typeof variant;
  walletHref?: string;
  linkTarget?: "_self" | "_top";
}

export interface IComponentPropsExtended {
  walletHref: string;
  linkTarget: "_self" | "_top";
}
