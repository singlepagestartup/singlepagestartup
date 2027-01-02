import type { ReactNode } from "react";

import type IconGlyphs from "../../../../../../shared/icon/singlepage/phosphor/icons.json";

export const variant = "content-authentication-split";

export interface IAuthenticationContent {
  intro: { title: string; paragraphs: string[] };
  images: { src: string; alt: string; assetId: string }[];
  aside: { title: string; paragraphs: string[] };
}

export interface IAuthenticationContentProps {
  variant?: "content-authentication-split";
  content?: IAuthenticationContent;
  language?: "ru" | "en";
  children?: ReactNode;
  media?: "cover" | "stack";
  asideIcon?: keyof typeof IconGlyphs;
}

type IVariantInputs = NonNullable<IAuthenticationContentProps>;

export interface IComponentProps extends Omit<IVariantInputs, "variant"> {
  variant?: "content-authentication-split";
}

export interface IComponentPropsExtended extends IComponentProps {}

export interface IAuthenticationPresentationProps extends Omit<
  IComponentProps,
  "variant"
> {
  variant:
    | "content-authentication-split"
    | "content-registration-split"
    | "content-forgot-password-split"
    | "content-reset-password-split";
}
