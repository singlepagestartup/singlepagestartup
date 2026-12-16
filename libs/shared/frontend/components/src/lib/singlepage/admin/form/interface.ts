import { ISpsComponentBase } from "@sps/ui-adapter";
import { IFindByIdProps } from "@sps/shared-frontend-api";

export interface IComponentProps<
  M extends { id?: string },
  V,
> extends ISpsComponentBase {
  variant: V;
  id?: string;
  data?: M;
  defaultPublicRead?: boolean;
  apiProps?: {
    params?: IFindByIdProps["params"];
    options?: IFindByIdProps["options"];
  };
  className?: string;
}

export interface IPublicReadCheckboxProps {
  language: string;
  id?: string;
  disabled?: boolean;
}

export type IComponentPropsExtended<
  M extends { id?: string },
  V,
  IComponentProps,
> = IComponentProps & {
  data?: M;
};
