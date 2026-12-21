import { Component as AdminSelectInput } from "./singlepage/admin/select-input";
export { Component as WidgetV2SelectInput } from "../../admin-v2-select-input";
import { variants as startupVariants } from "./startup/variants";

export const { "admin-select-input": WidgetSelectInput } = {
  "admin-select-input": AdminSelectInput,
  ...startupVariants,
};
