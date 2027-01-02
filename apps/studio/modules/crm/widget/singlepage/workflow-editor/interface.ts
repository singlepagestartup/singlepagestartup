import type { IComponentProps as ViewProps } from "../../../funnel";
export const variant = "workflow-editor" as const;
export interface IComponentProps extends Omit<
  Extract<ViewProps, { variant: typeof variant }>,
  "variant"
> {
  variant?: typeof variant;
}
export interface IComponentPropsExtended extends IComponentProps {}
