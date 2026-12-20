import type { CrmInputSelectOptionDefaultProps } from "./interface";
import { defaultCrmForm } from "../../../shared/demo-crm";

export const defaultCrmInputSelectOptionDefaultProps: CrmInputSelectOptionDefaultProps =
  {
    input: defaultCrmForm.steps[1].inputs[1],
    disabled: false,
    namePrefix: "crm",
  };
