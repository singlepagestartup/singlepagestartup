import * as singlepage from "./singlepage/steps.mjs";
import * as startup from "./startup/steps.mjs";
import { browserSteps } from "../browser-steps.mjs";

export const steps = browserSteps(singlepage, startup);
