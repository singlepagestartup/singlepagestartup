import type { IRenderRequest } from "@sps/notification/models/template/sdk/model";

export const variant = "singlepagestartup-email-verification-code" as const;

export interface IComponentProps extends IRenderRequest {
  variant: typeof variant;
}
