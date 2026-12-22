import { nonPublicMarkdownModel } from "@sps/shared-frontend-api";
import { render as renderDefault } from "./default";
import { render as renderHidden } from "./hidden";
import { render as renderContentEmail } from "./content-email";
import { render as renderContentTelegram } from "./content-telegram";
import { render as renderGenerateEmailEcommerceOrderStatusChangedDefault } from "./generate-email-ecommerce-order-status-changed-default";
import { render as renderGenerateEmailEcommerceOrderStatusChangedAdmin } from "./generate-email-ecommerce-order-status-changed-admin";
import { render as renderGenerateTelegramEcommerceOrderStatusChangedDefault } from "./generate-telegram-ecommerce-order-status-changed-default";
import { render as renderGenerateTelegramEcommerceOrderStatusChangedAdmin } from "./generate-telegram-ecommerce-order-status-changed-admin";
import { render as renderSinglePageStartupVerificationCode } from "./singlepagestartup-email-verification-code";
import { render as renderEmailVerificationCode } from "./email-verification-code";
import { render as renderResetPassword } from "./reset-password";
import { render as renderGenerateEmailAgentResultAdmin } from "./generate-email-agent-result-admin";
import { render as renderGenerateEmailCrmFormRequestCreatedAdmin } from "./generate-email-crm-form-request-created-admin";
import { render as renderGenerateTelegramCrmFormRequestCreatedAdmin } from "./generate-telegram-crm-form-request-created-admin";
import { render as renderGenerateTelegramSocialModuleMessageCreated } from "./generate-telegram-social-module-message-created";
import { render as renderAgentResult } from "./agent-result";
import { render as renderGenerateTelegramSocialMessage } from "./generate-telegram-social-message";
import { render as renderGenerateTelegramSocialModuleTelegramBotWelcomeMessageWithButtons } from "./generate-telegram-social-module-telegram-bot-welcome-message-with-buttons";

export const content = {
  ...nonPublicMarkdownModel,
  renderers: {
    default: renderDefault,
    hidden: renderHidden,
    "content-email": renderContentEmail,
    "content-telegram": renderContentTelegram,
    "generate-email-ecommerce-order-status-changed-default":
      renderGenerateEmailEcommerceOrderStatusChangedDefault,
    "generate-email-ecommerce-order-status-changed-admin":
      renderGenerateEmailEcommerceOrderStatusChangedAdmin,
    "generate-telegram-ecommerce-order-status-changed-default":
      renderGenerateTelegramEcommerceOrderStatusChangedDefault,
    "generate-telegram-ecommerce-order-status-changed-admin":
      renderGenerateTelegramEcommerceOrderStatusChangedAdmin,
    "reset-password": renderResetPassword,
    "email-verification-code": renderEmailVerificationCode,
    "singlepagestartup-email-verification-code":
      renderSinglePageStartupVerificationCode,
    "generate-email-agent-result-admin": renderGenerateEmailAgentResultAdmin,
    "generate-email-crm-form-request-created-admin":
      renderGenerateEmailCrmFormRequestCreatedAdmin,
    "generate-telegram-crm-form-request-created-admin":
      renderGenerateTelegramCrmFormRequestCreatedAdmin,
    "generate-telegram-social-module-message-created":
      renderGenerateTelegramSocialModuleMessageCreated,
    "agent-result": renderAgentResult,
    "generate-telegram-social-message": renderGenerateTelegramSocialMessage,
    "generate-telegram-social-module-telegram-bot-welcome-message-with-buttons":
      renderGenerateTelegramSocialModuleTelegramBotWelcomeMessageWithButtons,
  },
};
