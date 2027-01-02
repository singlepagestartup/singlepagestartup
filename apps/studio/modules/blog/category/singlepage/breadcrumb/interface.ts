export const variant = "breadcrumb" as const;
export interface IComponentProps {
  id: string;
  href?: string;
  target?: "_self" | "_top" | "_blank";
  title: string;
  variant?: typeof variant;
}
export interface IComponentPropsExtended extends IComponentProps {}
