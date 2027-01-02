export const variant = "subject-me-authentication-registration-split" as const;
export interface IProps {
  language?: "ru" | "en";
}
export interface IComponentProps extends IProps {
  variant?: typeof variant;
}
export interface IComponentPropsExtended extends IComponentProps {}
