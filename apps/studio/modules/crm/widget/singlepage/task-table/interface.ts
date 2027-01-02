import type { IComponentProps as ViewProps } from "../../../task";
export const variant = "task-table" as const;
export interface IComponentProps extends Omit<
  Extract<ViewProps, { variant: typeof variant }>,
  "variant"
> {
  variant?: typeof variant;
}
export interface IComponentPropsExtended extends IComponentProps {}
