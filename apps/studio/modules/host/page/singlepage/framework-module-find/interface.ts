export const variant = "framework-module-find" as const;

export interface IComponentProps {
  variant?: typeof variant;
  showFilters?: boolean;
}

export interface IComponentPropsExtended extends IComponentProps {}
