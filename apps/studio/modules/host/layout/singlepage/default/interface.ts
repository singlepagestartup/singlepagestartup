import type { IHostStudioProviderProps } from "../../../page/singlepage/composition/HostRecords/index";

import type { IWebsiteLayoutProps } from "../website/interface";

export const variant = "default";

export interface IHostLayoutDefaultProps
  extends
    Omit<IHostStudioProviderProps, "children">,
    Omit<IWebsiteLayoutProps, "variant"> {
  variant?: "default";
  id?: string;
}

type IVariantInputs = NonNullable<IHostLayoutDefaultProps>;

export interface IComponentProps extends Omit<IVariantInputs, "variant"> {
  variant?: "default";
}

export interface IComponentPropsExtended extends IComponentProps {}
