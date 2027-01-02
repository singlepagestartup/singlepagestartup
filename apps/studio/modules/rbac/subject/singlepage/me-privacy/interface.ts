export const variant = "me-privacy" as const;
export interface IComponentProps {
  language?: "ru" | "en";
  variant?: typeof variant;
}
export interface IComponentPropsExtended extends IComponentProps {}
