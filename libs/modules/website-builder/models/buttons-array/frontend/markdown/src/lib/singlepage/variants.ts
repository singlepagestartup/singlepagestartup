import type { IContentModel } from "@sps/shared-frontend-api";
import { api } from "@sps/website-builder/models/buttons-array/sdk/server";
import { policy as policyActions, render as renderActions } from "./actions";
import {
  policy as policyActionsFull,
  render as renderActionsFull,
} from "./actions-full";
import { policy as policyDefault, render as renderDefault } from "./default";
import {
  policy as policyNavigation,
  render as renderNavigation,
} from "./navigation";
import {
  policy as policyNavigationInline,
  render as renderNavigationInline,
} from "./navigation-inline";
import {
  policy as policyFooterColumn,
  render as renderFooterColumn,
} from "./footer-column";
import {
  policy as policyInternationalization,
  render as renderInternationalization,
} from "./internationalization";
import { render as renderHidden } from "./hidden";

export const content = {
  api,
  variants: {
    actions: policyActions,
    "actions-full": policyActionsFull,
    default: policyDefault,
    navigation: policyNavigation,
    "navigation-inline": policyNavigationInline,
    "footer-column": policyFooterColumn,
    internationalization: policyInternationalization,
  },
  renderers: {
    actions: renderActions,
    "actions-full": renderActionsFull,
    default: renderDefault,
    navigation: renderNavigation,
    "navigation-inline": renderNavigationInline,
    "footer-column": renderFooterColumn,
    internationalization: renderInternationalization,
    hidden: renderHidden,
  },
} satisfies IContentModel;
