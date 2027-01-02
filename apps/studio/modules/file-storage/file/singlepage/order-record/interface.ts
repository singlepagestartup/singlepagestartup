export const variant = "order-record" as const;
export interface IComponentProps {
  id: string;
  en: boolean;
  status: string;
  rows: [string, string][];
  variant?: typeof variant;
}
export interface IComponentPropsExtended extends IComponentProps {}
