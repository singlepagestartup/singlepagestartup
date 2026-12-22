import type { IdentityFindDefaultProps } from "./interface";
import { defaultRbacIdentities } from "../../../shared";

export const defaultIdentityFindDefaultProps: IdentityFindDefaultProps = {
  title: "Identities",
  description:
    "Each identity is an independent login method. Actions differ by provider type.",
  emptyLabel: "No identities linked to this subject.",
  identities: defaultRbacIdentities,
};
