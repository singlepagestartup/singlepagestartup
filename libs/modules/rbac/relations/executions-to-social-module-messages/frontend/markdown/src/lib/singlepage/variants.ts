import { nonPublicMarkdownRelation } from "@sps/shared-frontend-api";
import { render as renderDefault } from "./default";
import { render as renderHidden } from "./hidden";
import { render as renderOriginInput } from "./origin-input";
import { render as renderInput } from "./input";
import { render as renderOutput } from "./output";

export const content = {
  ...nonPublicMarkdownRelation,
  renderers: {
    default: renderDefault,
    hidden: renderHidden,
    "origin-input": renderOriginInput,
    input: renderInput,
    output: renderOutput,
  },
};
