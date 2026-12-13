import type { IContentModel } from "@sps/shared-frontend-api";
import { api } from "@sps/website-builder/models/button/sdk/server";
import { policy as policyAction, render as renderAction } from "./action";
import {
  policy as policyActionInverse,
  render as renderActionInverse,
} from "./action-inverse";
import {
  policy as policyActionOutlineInverse,
  render as renderActionOutlineInverse,
} from "./action-outline-inverse";
import { policy as policyDefault, render as renderDefault } from "./default";
import {
  policy as policyDestructive,
  render as renderDestructive,
} from "./destructive";
import {
  policy as policyFooterLink,
  render as renderFooterLink,
} from "./footer-link";
import { policy as policyGhost, render as renderGhost } from "./ghost";
import { policy as policyLink, render as renderLink } from "./link";
import {
  policy as policyNavigation,
  render as renderNavigation,
} from "./navigation";
import {
  policy as policyNavigationInverse,
  render as renderNavigationInverse,
} from "./navigation-inverse";
import { policy as policyOutline, render as renderOutline } from "./outline";
import { policy as policyPrimary, render as renderPrimary } from "./primary";
import {
  policy as policyRepository,
  render as renderRepository,
} from "./repository";
import {
  policy as policyRepositoryLink,
  render as renderRepositoryLink,
} from "./repository-link";
import {
  policy as policySecondary,
  render as renderSecondary,
} from "./secondary";
import {
  policy as policyTextAction,
  render as renderTextAction,
} from "./text-action";
import { render as renderHidden } from "./hidden";

export const content = {
  api,
  variants: {
    action: policyAction,
    "action-inverse": policyActionInverse,
    "action-outline-inverse": policyActionOutlineInverse,
    default: policyDefault,
    destructive: policyDestructive,
    "footer-link": policyFooterLink,
    ghost: policyGhost,
    link: policyLink,
    navigation: policyNavigation,
    "navigation-inverse": policyNavigationInverse,
    outline: policyOutline,
    primary: policyPrimary,
    repository: policyRepository,
    "repository-link": policyRepositoryLink,
    secondary: policySecondary,
    "text-action": policyTextAction,
  },
  renderers: {
    action: renderAction,
    "action-inverse": renderActionInverse,
    "action-outline-inverse": renderActionOutlineInverse,
    default: renderDefault,
    destructive: renderDestructive,
    "footer-link": renderFooterLink,
    ghost: renderGhost,
    link: renderLink,
    navigation: renderNavigation,
    "navigation-inverse": renderNavigationInverse,
    outline: renderOutline,
    primary: renderPrimary,
    repository: renderRepository,
    "repository-link": renderRepositoryLink,
    secondary: renderSecondary,
    "text-action": renderTextAction,
    hidden: renderHidden,
  },
} satisfies IContentModel;
