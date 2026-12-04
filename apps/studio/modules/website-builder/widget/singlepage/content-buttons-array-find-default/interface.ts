import type { ForwardRefExoticComponent, RefAttributes, SVGProps } from "react";

export const variant = "content-buttons-array-find-default";

export type ContentButtonsArrayFindDefaultProps = {
  label: string;
  integrations: {
    icon: ForwardRefExoticComponent<
      Omit<IModuleIconProps, "ref"> & RefAttributes<SVGSVGElement>
    >;
    label: string;
  }[];
};

type IVariantInputs = NonNullable<
  Partial<ContentButtonsArrayFindDefaultProps> & {
    variant?: "content-buttons-array-find-default";
  }
>;

export interface IComponentProps extends Omit<IVariantInputs, "variant"> {
  variant?: "content-buttons-array-find-default";
}

export interface IComponentPropsExtended extends IComponentProps {}

export interface IModuleIconProps extends SVGProps<SVGSVGElement> {
  size?: number;
}
