import { Component as Hidden } from "@sps/shared-frontend-components/singlepage/hidden";
import { Component as AdminV2Records, variant } from "./admin-v2-records";

import { Component as Form } from "./admin-v2/form";

import { Component as SelectInput } from "./admin-v2/select-input";

export const variants = {
  hidden: Hidden,
  [variant]: AdminV2Records,
  "admin-v2-form": Form,
  "admin-v2-select-input": SelectInput,
};
