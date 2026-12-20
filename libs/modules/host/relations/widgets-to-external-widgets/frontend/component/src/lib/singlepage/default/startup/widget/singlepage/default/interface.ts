import type { ISpsComponentBase } from "@sps/ui-adapter";
import type { IModel } from "@sps/startup/models/widget/sdk/model";

export const variant = "default" as const;

export interface IComponentProps extends ISpsComponentBase {
  url: string;
  variant: typeof variant;
  data: IModel;
}
