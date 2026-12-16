import type { ComponentType, ReactNode } from "react";
import type {
  IRenderRequest,
  IVerificationCode,
} from "@sps/notification/models/template/sdk/model";

export const variant = "email-verification-code" as const;

export interface IComponentProps extends IRenderRequest {
  variant: typeof variant;
}

export interface IServerProps extends IRenderRequest {
  Message?: ComponentType<IMessageProps>;
}

export interface IComponentPropsExtended extends IServerProps {
  data: IVerificationCode;
}

export interface IMessageProps {
  title: string | null;
  content: ReactNode;
  code: string | null;
  codeLabel: string;
  expiry: string;
  notice: string;
}
