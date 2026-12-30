export const variant = "social-module-chat-list" as const;
export interface IComponentProps {
  variant?: typeof variant;
  empty?: boolean;
  state?: "ready" | "loading" | "error";
  language?: "en" | "ru";
}
export interface IComponentPropsExtended extends IComponentProps {}
