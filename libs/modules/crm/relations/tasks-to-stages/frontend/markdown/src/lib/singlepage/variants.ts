import { nonPublicMarkdownRelation } from "@sps/shared-frontend-api";
import { render as renderDefault } from "./default";
import { render as renderHidden } from "./hidden";
import { render as renderHistory } from "./history";
import { render as renderPending } from "./pending";
import { render as renderRequired } from "./required";
import { render as renderCurrent } from "./current";
import { render as renderCompleted } from "./completed";
import { render as renderClosed } from "./closed";

export const content = {
  ...nonPublicMarkdownRelation,
  renderers: {
    default: renderDefault,
    hidden: renderHidden,
    history: renderHistory,
    pending: renderPending,
    required: renderRequired,
    current: renderCurrent,
    completed: renderCompleted,
    closed: renderClosed,
  },
};
