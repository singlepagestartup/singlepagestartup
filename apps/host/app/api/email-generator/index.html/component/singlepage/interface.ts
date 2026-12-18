import { IComponentProps as IContentEmailProps } from "./content-email";
import type { IComponentProps as ISinglePageStartupVerificationCodeProps } from "./singlepagestartup-email-verification-code";
import type { IComponentProps as IEmailVerificationCodeProps } from "./email-verification-code";
import { IComponentProps as IGenerateEmailEcommerceOrderStatusChangedDefaultComponentProps } from "./generate-email-ecommerce-order-status-changed-default";
import type { IComponentProps as IGenerateEmailEcommerceOrderStatusChangedAdminComponentProps } from "./generate-email-ecommerce-order-status-changed-admin";
import { IComponentProps as IResetPasswordComponentProps } from "./reset-password";
import { IComponentProps as IGenerateEmailAgentResultAdminComponentProps } from "./generate-email-agent-result-admin";
import { IComponentProps as IGenerateEmailCrmFormRequestCreatedAdmin } from "./generate-email-crm-form-request-created-admin";

export type IComponentProps =
  | IContentEmailProps
  | IEmailVerificationCodeProps
  | ISinglePageStartupVerificationCodeProps
  | IGenerateEmailEcommerceOrderStatusChangedDefaultComponentProps
  | IGenerateEmailEcommerceOrderStatusChangedAdminComponentProps
  | IResetPasswordComponentProps
  | IGenerateEmailAgentResultAdminComponentProps
  | IGenerateEmailCrmFormRequestCreatedAdmin;
