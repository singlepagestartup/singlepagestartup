import { Component as Hidden } from "@sps/shared-frontend-components/singlepage/hidden";
import { Component as AdminV2Records, variant } from "./admin-v2-records";

export const variants = {
  hidden: Hidden,
  [variant]: AdminV2Records,
};
