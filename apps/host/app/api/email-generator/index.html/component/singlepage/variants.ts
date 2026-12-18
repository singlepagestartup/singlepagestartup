import { Component as ContentEmail } from "./content-email";
import { Component as SinglePageStartupVerificationCode } from "./singlepagestartup-email-verification-code";
import { Component as EmailVerificationCode } from "./email-verification-code";
import { Component as GenerateEmailEcommerceOrderStatusChangedDefault } from "./generate-email-ecommerce-order-status-changed-default";
import { Component as GenerateEmailEcommerceOrderStatusChangedAdmin } from "./generate-email-ecommerce-order-status-changed-admin";
import { Component as ResetPassword } from "./reset-password";
import { Component as GenerateEmailAgentResultAdmin } from "./generate-email-agent-result-admin";
import { Component as GenerateEmailCrmFormRequestCreatedAdmin } from "./generate-email-crm-form-request-created-admin";

export const variants = {
  "content-email": ContentEmail,
  "email-verification-code": EmailVerificationCode,
  "singlepagestartup-email-verification-code":
    SinglePageStartupVerificationCode,
  "generate-email-ecommerce-order-status-changed-default":
    GenerateEmailEcommerceOrderStatusChangedDefault,
  "generate-email-ecommerce-order-status-changed-admin":
    GenerateEmailEcommerceOrderStatusChangedAdmin,
  "reset-password": ResetPassword,
  "generate-email-agent-result-admin": GenerateEmailAgentResultAdmin,
  "generate-email-crm-form-request-created-admin":
    GenerateEmailCrmFormRequestCreatedAdmin,
};
