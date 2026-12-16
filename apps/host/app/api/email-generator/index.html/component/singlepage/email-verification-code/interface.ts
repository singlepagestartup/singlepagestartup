import type {
  IRenderRequest,
  IVerificationCode,
} from "@sps/notification/models/template/sdk/model";

export const variant = "email-verification-code" as const;

export interface IComponentProps extends IRenderRequest {
  variant: typeof variant;
}

export interface IComponentPropsExtended extends IComponentProps {
  data: IVerificationCode;
}
