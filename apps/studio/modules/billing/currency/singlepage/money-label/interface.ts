export const variant = "money-label" as const;
export interface IComponentProps {
  code: string;
  label: string;
  variant?: typeof variant;
}
export interface IComponentPropsExtended extends IComponentProps {}
