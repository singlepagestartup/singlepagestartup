import { Component as AdminSelectInput } from "./singlepage/admin/select-input";
import { Component as AdminV2SelectInput } from "./singlepage/admin-v2/select-input";
import { variants as startupVariants } from "./startup/variants";

export const {
  "admin-select-input": WidgetSelectInput,
  "admin-v2-select-input": WidgetV2SelectInput,
} = {
  "admin-select-input": AdminSelectInput,
  "admin-v2-select-input": AdminV2SelectInput,
  ...startupVariants,
};
