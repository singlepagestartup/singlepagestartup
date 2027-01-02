export { Component } from "./Component";
export type { IComponentProps } from "./interface";

export type { ProductTierProps } from "./interface";

export { defaultProductOverviewDefaultProps } from "./singlepage/overview-default/Component";

export type { ProductOverviewDefaultProps } from "./interface";

export type {
  ProductCardProps,
  IProductCardAttribute,
  IProductCardPrice,
  IProductCardOffer,
  IProductCardOption,
  IProductCardOptionValue,
  IProductCardPaymentMethod,
  IProductCardSelection,
  IProductCardCheckout,
} from "./interface";

export { Skeleton } from "./Skeleton";
export type { ISkeletonProps } from "./interface";

export type {
  ProductCardMedia,
  ProductCardCategory,
} from "./singlepage/card/interface";
export { defaultProductCardProps } from "./singlepage/card/Component";

export type { GalleryImage } from "./singlepage/gallery/interface";
export {
  serviceOverview,
  depositOverview,
} from "./singlepage/overview-default/fixtures";
export {
  orderProducts,
  orderProductOverview,
} from "./singlepage/overview-default/orderProducts";
export { accessProducts } from "./shared/access";
