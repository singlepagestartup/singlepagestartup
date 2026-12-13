import { Component as Hidden } from "@sps/shared-frontend-components/singlepage/hidden";
import { Component, variant } from "./find";

export const variants = {
  hidden: Hidden,
  [variant]: Component,
};
