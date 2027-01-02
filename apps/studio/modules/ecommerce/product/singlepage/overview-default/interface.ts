import type { ProductCardProps } from "../card/interface";
import type { GalleryImage } from "../gallery/interface";
import type { IComponentProps as WidgetProps } from "../../../../website-builder/widget";

export const variant = "overview-default";

export interface ProductOverviewDefaultProps {
  variant?: typeof variant;
  product: ProductCardProps;
  gallery: GalleryImage[];
  widgets: {
    id: string;
    widget: Extract<
      WidgetProps,
      { variant: "content-feature-split" | "content-rich" }
    >;
  }[];
  purchase?: React.ReactNode;
}

export interface IComponentProps extends Partial<ProductOverviewDefaultProps> {}
export interface IComponentPropsExtended extends IComponentProps {}
