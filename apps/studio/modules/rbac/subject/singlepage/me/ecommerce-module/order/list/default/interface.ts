export const variant = "me-ecommerce-module-order-list";
export interface ISubjectOrderListProps {
  variant?: typeof variant;
  empty?: boolean;
  language?: "ru" | "en";
  orderHrefs?: Record<string, string>;
}
export interface IComponentProps extends ISubjectOrderListProps {}
export interface IComponentPropsExtended extends IComponentProps {}
