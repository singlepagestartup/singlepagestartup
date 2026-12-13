import { nonPublicMarkdownModel } from "@sps/shared-frontend-api";
import { render as renderDefault } from "./default";
import { render as renderHidden } from "./hidden";
import { render as renderMeAccount } from "./me-account";
import { render as renderMeBlogModuleArticleCreateDefault } from "./me-blog-module-article-create-default";
import { render as renderAuthenticationEmailAndPasswordResetPasswordFormDefault } from "./authentication-email-and-password-reset-password-form-default";
import { render as renderAuthenticationEmailAndPasswordForgotPasswordFormDefault } from "./authentication-email-and-password-forgot-password-form-default";
import { render as renderAuthenticationEmailAndPasswordRegistrationFormDefault } from "./authentication-email-and-password-registration-form-default";
import { render as renderAuthenticationEmailAndPasswordAuthenticationFormDefault } from "./authentication-email-and-password-authentication-form-default";
import { render as renderMeSocialModuleProfileIdUpdateAiChat } from "./me-social-module-profile-id-update-ai-chat";
import { render as renderMeSocialModuleProfileIdAvatarUpdateAiChat } from "./me-social-module-profile-id-avatar-update-ai-chat";
import { render as renderMeIdentityIdSettingsAiChat } from "./me-identity-id-settings-ai-chat";
import { render as renderMeSocialModuleProfileListSettingsAiChat } from "./me-social-module-profile-list-settings-ai-chat";
import { render as renderMeIdentityListSettingsAiChat } from "./me-identity-list-settings-ai-chat";
import { render as renderMeSocialModuleProfileIdChatIdThreadIdMessageListAiChat } from "./me-social-module-profile-id-chat-id-thread-id-message-list-ai-chat";
import { render as renderMeSocialModuleProfileIdChatIdThreadIdMessageCreateAiChat } from "./me-social-module-profile-id-chat-id-thread-id-message-create-ai-chat";
import { render as renderMeSocialModuleProfileIdChatIdThreadIdKnowledgeModuleSourceIdUpdateAiChat } from "./me-social-module-profile-id-chat-id-thread-id-knowledge-module-source-id-update-ai-chat";
import { render as renderMeSocialModuleProfileIdChatIdThreadIdKnowledgeModuleSourceListDocumentAiChat } from "./me-social-module-profile-id-chat-id-thread-id-knowledge-module-source-list-document-ai-chat";
import { render as renderMeSocialModuleProfileIdChatIdThreadIdDownloadAiChat } from "./me-social-module-profile-id-chat-id-thread-id-download-ai-chat";
import { render as renderMeCrmModuleFormRequestCreate } from "./me-crm-module-form-request-create";
import { render as renderMeEcommerceModuleOrderListAiChat } from "./me-ecommerce-module-order-list-ai-chat";
import { render as renderMeAccountMenuDefault } from "./me-account-menu-default";
import { render as renderMeSocialModuleProfileIdChatIdThreadIdAiChat } from "./me-social-module-profile-id-chat-id-thread-id-ai-chat";
import { render as renderAgent } from "./agent";
import { render as renderProviderAgent } from "./provider-agent";

export const content = {
  ...nonPublicMarkdownModel,
  renderers: {
    default: renderDefault,
    hidden: renderHidden,
    "me-account": renderMeAccount,
    "me-blog-module-article-create-default":
      renderMeBlogModuleArticleCreateDefault,
    "authentication-email-and-password-reset-password-form-default":
      renderAuthenticationEmailAndPasswordResetPasswordFormDefault,
    "authentication-email-and-password-forgot-password-form-default":
      renderAuthenticationEmailAndPasswordForgotPasswordFormDefault,
    "authentication-email-and-password-registration-form-default":
      renderAuthenticationEmailAndPasswordRegistrationFormDefault,
    "authentication-email-and-password-authentication-form-default":
      renderAuthenticationEmailAndPasswordAuthenticationFormDefault,
    "me-social-module-profile-id-update-ai-chat":
      renderMeSocialModuleProfileIdUpdateAiChat,
    "me-social-module-profile-id-avatar-update-ai-chat":
      renderMeSocialModuleProfileIdAvatarUpdateAiChat,
    "me-identity-id-settings-ai-chat": renderMeIdentityIdSettingsAiChat,
    "me-social-module-profile-list-settings-ai-chat":
      renderMeSocialModuleProfileListSettingsAiChat,
    "me-identity-list-settings-ai-chat": renderMeIdentityListSettingsAiChat,
    "me-social-module-profile-id-chat-id-thread-id-message-list-ai-chat":
      renderMeSocialModuleProfileIdChatIdThreadIdMessageListAiChat,
    "me-social-module-profile-id-chat-id-thread-id-message-create-ai-chat":
      renderMeSocialModuleProfileIdChatIdThreadIdMessageCreateAiChat,
    "me-social-module-profile-id-chat-id-thread-id-knowledge-module-source-id-update-ai-chat":
      renderMeSocialModuleProfileIdChatIdThreadIdKnowledgeModuleSourceIdUpdateAiChat,
    "me-social-module-profile-id-chat-id-thread-id-knowledge-module-source-list-document-ai-chat":
      renderMeSocialModuleProfileIdChatIdThreadIdKnowledgeModuleSourceListDocumentAiChat,
    "me-social-module-profile-id-chat-id-thread-id-download-ai-chat":
      renderMeSocialModuleProfileIdChatIdThreadIdDownloadAiChat,
    "me-crm-module-form-request-create": renderMeCrmModuleFormRequestCreate,
    "me-ecommerce-module-order-list-ai-chat":
      renderMeEcommerceModuleOrderListAiChat,
    "me-account-menu-default": renderMeAccountMenuDefault,
    "me-social-module-profile-id-chat-id-thread-id-ai-chat":
      renderMeSocialModuleProfileIdChatIdThreadIdAiChat,
    agent: renderAgent,
    "provider-agent": renderProviderAgent,
  },
};
