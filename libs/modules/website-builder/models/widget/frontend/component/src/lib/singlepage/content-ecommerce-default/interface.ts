import type { IModel } from "@sps/website-builder/models/widget/sdk/model";
import type {
  IComponentProps as IParent,
  IComponentPropsExtended as IParentExtended,
} from "@sps/shared-frontend-components/singlepage/default/interface";
export interface IWorkPageSlots {
  workPage?: {
    /** Use the stored title by default. A child with its own heading passes false. */
    title?: string | false;
    /** Keep explanatory content available below the form. */
    detailsLabel?: string;
  };
}

export const variant = "content-ecommerce-default" as const;
export interface IComponentProps extends IParent<IModel, typeof variant> {
  slots?: IWorkPageSlots;
  children?: React.ReactNode;
}
export interface IComponentPropsExtended extends IParentExtended<
  IModel,
  typeof variant,
  IComponentProps
> {}
