import type { IContentModel } from "@sps/shared-frontend-api";
import { api } from "@sps/blog/models/article/sdk/server";
import { policy as policyDefault, render as renderDefault } from "./default";
import { policy as policyCard, render as renderCard } from "./card";
import {
  policy as policyOverviewDefault,
  render as renderOverviewDefault,
} from "./overview-default";
import { render as renderGuideCard } from "./guide-card";
import { render as renderHidden } from "./hidden";
import { render as renderOverviewWithPrivateContentDefault } from "./overview-with-private-content-default";
import { render as renderPublicationWithPrivateContent } from "./publication-with-private-content";

export const content = {
  api,
  requireExactRead: true,
  routeSource: "blog.articles",
  variants: {
    default: policyDefault,
    card: policyCard,
    "overview-default": policyOverviewDefault,
  },
  renderers: {
    "publication-with-private-content": renderPublicationWithPrivateContent,
    default: renderDefault,
    card: renderCard,
    "guide-card": renderGuideCard,
    "overview-default": renderOverviewDefault,
    hidden: renderHidden,
    "overview-with-private-content-default":
      renderOverviewWithPrivateContentDefault,
  },
} satisfies IContentModel;
