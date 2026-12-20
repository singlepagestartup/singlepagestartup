import type { IContentModel } from "@sps/shared-frontend-api";
import { api } from "@sps/website-builder/models/widget/sdk/server";
import {
  policy as policyContentAiChatMaterialsProcessing,
  render as renderContentAiChatMaterialsProcessing,
} from "./content-ai-chat-materials-processing";
import {
  policy as policyContentAuthenticationDefault,
  render as renderContentAuthenticationDefault,
} from "./content-authentication-default";
import {
  policy as policyContentCollection,
  render as renderContentCollection,
} from "./content-collection";
import {
  policy as policyContentConsultant,
  render as renderContentConsultant,
} from "./content-consultant";
import {
  policy as policyContentCta,
  render as renderContentCta,
} from "./content-cta";
import {
  policy as policyContentDefault,
  render as renderContentDefault,
} from "./content-default";
import {
  policy as policyContentDefinitionGrid,
  render as renderContentDefinitionGrid,
} from "./content-definition-grid";
import {
  policy as policyContentDefinitionGridPage,
  render as renderContentDefinitionGridPage,
} from "./content-definition-grid-page";
import {
  policy as policyContentEcommerceDefault,
  render as renderContentEcommerceDefault,
} from "./content-ecommerce-default";
import {
  policy as policyContentFaq,
  render as renderContentFaq,
} from "./content-faq";
import {
  policy as policyContentFeatureFindCard,
  render as renderContentFeatureFindCard,
} from "./content-feature-find-card";
import {
  policy as policyContentFeatureFindRow,
  render as renderContentFeatureFindRow,
} from "./content-feature-find-row";
import {
  policy as policyContentFeatureSplit,
  render as renderContentFeatureSplit,
} from "./content-feature-split";
import {
  policy as policyContentFeatureSplitReverse,
  render as renderContentFeatureSplitReverse,
} from "./content-feature-split-reverse";
import {
  policy as policyContentForm,
  render as renderContentForm,
} from "./content-form";
import {
  policy as policyContentHelpDefault,
  render as renderContentHelpDefault,
} from "./content-help-default";
import {
  policy as policyContentHero,
  render as renderContentHero,
} from "./content-hero";
import {
  policy as policyContentOffer,
  render as renderContentOffer,
} from "./content-offer";
import {
  policy as policyContentOfferCard,
  render as renderContentOfferCard,
} from "./content-offer-card";
import {
  policy as policyContentPageHeader,
  render as renderContentPageHeader,
} from "./content-page-header";
import {
  policy as policyContentProjectContext,
  render as renderContentProjectContext,
} from "./content-project-context";
import {
  policy as policyContentRich,
  render as renderContentRich,
} from "./content-rich";
import {
  policy as policyContentServiceDetail,
  render as renderContentServiceDetail,
} from "./content-service-detail";
import {
  policy as policyContentServiceList,
  render as renderContentServiceList,
} from "./content-service-list";
import {
  policy as policyContentShowcase,
  render as renderContentShowcase,
} from "./content-showcase";
import {
  policy as policyContentSteps,
  render as renderContentSteps,
} from "./content-steps";
import { policy as policyDefault, render as renderDefault } from "./default";
import {
  policy as policyFooterAiChat,
  render as renderFooterAiChat,
} from "./footer-ai-chat";
import {
  policy as policyFooterDefault,
  render as renderFooterDefault,
} from "./footer-default";
import {
  policy as policyNavbarDefault,
  render as renderNavbarDefault,
} from "./navbar-default";
import { render as renderHidden } from "./hidden";
import { render as renderContentWalletAccounts } from "./content-wallet-accounts";
import { render as renderContentSocialChatDefault } from "./content-social-chat-default";

import { render as renderContentProtectedRich } from "./content-protected-rich";
import { render as renderContentAiChatHelp } from "./content-ai-chat-help";
import { render as renderContentAiChatProfileCreate } from "./content-ai-chat-profile-create";
import { render as renderLandingAiChat } from "./landing-ai-chat";
import { render as renderNavbarAiChat } from "./navbar-ai-chat";

export const content = {
  api,
  variants: {
    "content-ai-chat-materials-processing":
      policyContentAiChatMaterialsProcessing,
    "content-authentication-default": policyContentAuthenticationDefault,
    "content-collection": policyContentCollection,
    "content-consultant": policyContentConsultant,
    "content-cta": policyContentCta,
    "content-default": policyContentDefault,
    "content-definition-grid": policyContentDefinitionGrid,
    "content-definition-grid-page": policyContentDefinitionGridPage,
    "content-ecommerce-default": policyContentEcommerceDefault,
    "content-faq": policyContentFaq,
    "content-feature-find-card": policyContentFeatureFindCard,
    "content-feature-find-row": policyContentFeatureFindRow,
    "content-feature-split": policyContentFeatureSplit,
    "content-feature-split-reverse": policyContentFeatureSplitReverse,
    "content-form": policyContentForm,
    "content-help-default": policyContentHelpDefault,
    "content-hero": policyContentHero,
    "content-offer": policyContentOffer,
    "content-offer-card": policyContentOfferCard,
    "content-page-header": policyContentPageHeader,
    "content-project-context": policyContentProjectContext,
    "content-rich": policyContentRich,
    "content-service-detail": policyContentServiceDetail,
    "content-service-list": policyContentServiceList,
    "content-showcase": policyContentShowcase,
    "content-steps": policyContentSteps,
    default: policyDefault,
    "footer-ai-chat": policyFooterAiChat,
    "footer-default": policyFooterDefault,
    "navbar-default": policyNavbarDefault,
  },
  renderers: {
    "content-protected-rich": renderContentProtectedRich,
    "content-ai-chat-materials-processing":
      renderContentAiChatMaterialsProcessing,
    "content-authentication-default": renderContentAuthenticationDefault,
    "content-collection": renderContentCollection,
    "content-consultant": renderContentConsultant,
    "content-cta": renderContentCta,
    "content-default": renderContentDefault,
    "content-definition-grid": renderContentDefinitionGrid,
    "content-definition-grid-page": renderContentDefinitionGridPage,
    "content-ecommerce-default": renderContentEcommerceDefault,
    "content-faq": renderContentFaq,
    "content-feature-find-card": renderContentFeatureFindCard,
    "content-feature-find-row": renderContentFeatureFindRow,
    "content-feature-split": renderContentFeatureSplit,
    "content-feature-split-reverse": renderContentFeatureSplitReverse,
    "content-form": renderContentForm,
    "content-help-default": renderContentHelpDefault,
    "content-hero": renderContentHero,
    "content-offer": renderContentOffer,
    "content-offer-card": renderContentOfferCard,
    "content-page-header": renderContentPageHeader,
    "content-project-context": renderContentProjectContext,
    "content-rich": renderContentRich,
    "content-service-detail": renderContentServiceDetail,
    "content-service-list": renderContentServiceList,
    "content-showcase": renderContentShowcase,
    "content-steps": renderContentSteps,
    default: renderDefault,
    "footer-ai-chat": renderFooterAiChat,
    "footer-default": renderFooterDefault,
    "navbar-default": renderNavbarDefault,
    hidden: renderHidden,
    "content-wallet-accounts": renderContentWalletAccounts,
    "content-social-chat-default": renderContentSocialChatDefault,
    "content-ai-chat-help": renderContentAiChatHelp,
    "content-ai-chat-profile-create": renderContentAiChatProfileCreate,
    "landing-ai-chat": renderLandingAiChat,
    "navbar-ai-chat": renderNavbarAiChat,
  },
} satisfies IContentModel;
