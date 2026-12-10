import type { ForwardRefExoticComponent, RefAttributes, SVGProps } from "react";

export const variant = "content-feature-find-card";

export type ContentFeatureFindCardProps = {
  eyebrow: string;
  title: string;
  description: string;
  features: {
    icon: ForwardRefExoticComponent<
      Omit<IModuleIconProps, "ref"> & RefAttributes<SVGSVGElement>
    >;
    title: string;
    description: string;
  }[];
};

type IVariantInputs = NonNullable<
  Partial<ContentFeatureFindCardProps> & {
    variant?: "content-feature-find-card";
  }
>;

export interface IComponentProps extends Omit<IVariantInputs, "variant"> {
  variant?: "content-feature-find-card";
}

export interface IComponentPropsExtended extends IComponentProps {}

export interface IModuleIconProps extends SVGProps<SVGSVGElement> {
  size?: number;
}
