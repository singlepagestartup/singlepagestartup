export const variant = "framework-module-slug" as const;

export interface IComponentProps {
  variant?: typeof variant;
  moduleSlug?: string;
  interactiveGuide?: boolean;
}

export interface IComponentPropsExtended extends IComponentProps {}
