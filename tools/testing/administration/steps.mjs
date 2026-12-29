import { browserSteps } from "../browser-steps.mjs";
import { adminSignIn } from "./page.mjs";
import * as access from "./access-steps.mjs";
import * as dashboard from "./dashboard-steps.mjs";
import * as overview from "./overview-steps.mjs";
import * as widgets from "./widgets-steps.mjs";
import * as products from "./products-steps.mjs";
import * as panel from "./panel-steps.mjs";
import * as relations from "./relations-steps.mjs";
import * as startup from "./startup/steps.mjs";

export const steps = browserSteps(
  {
    adminSignIn,
    ...access,
    ...dashboard,
    ...overview,
    ...widgets,
    ...products,
    ...panel,
    ...relations,
  },
  startup,
);
