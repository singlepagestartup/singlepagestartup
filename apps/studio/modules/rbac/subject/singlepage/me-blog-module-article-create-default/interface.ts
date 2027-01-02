export const variant = "me-blog-module-article-create-default" as const;
export interface IComponentProps {
  variant?: typeof variant;
  signedIn?: boolean;
  language?: "en" | "ru";
  secondaryAction?: import("react").ReactNode;
  pending?: boolean;
  error?: string;
  rejected?: boolean;
  onEditDraft?: () => void;
}
export interface IComponentPropsExtended extends IComponentProps {}
