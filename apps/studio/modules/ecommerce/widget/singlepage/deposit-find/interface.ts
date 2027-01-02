export const variant = "deposit-find" as const;
export interface IComponentProps {
  variant?: typeof variant;
  language?: "en" | "ru";
  widgetId?: string;
  purchase: React.ReactNode;
}
export interface IComponentPropsExtended extends IComponentProps {}
