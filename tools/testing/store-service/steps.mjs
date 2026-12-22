import { publishServiceTariff } from "../administration/offer.mjs";
import * as administration from "../administration/page.mjs";
import { register } from "../authentication/registration.mjs";
import { session } from "../authentication/session.mjs";
import * as funding from "../store-funding/steps.mjs";
import * as employees from "../store-employee/steps.mjs";
import * as product from "./product.mjs";
import * as order from "./order.mjs";
import * as boundaries from "./boundaries.mjs";
import * as startup from "./startup/steps.mjs";
import { browserSteps } from "../browser-steps.mjs";

export const steps = browserSteps(
  {
    ...administration,
    publishServiceTariff,
    ...funding,
    ...employees,
    ...product,
    ...order,
    ...boundaries,
    register,
    session,
  },
  startup,
);
