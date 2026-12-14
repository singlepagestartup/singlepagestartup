import { translate } from "@sps/shared-configuration";
import singlepageLabels from "./singlepage/subscription-intervals.json";
import startupLabels from "./startup/subscription-intervals.json";

export function subscriptionIntervalLabel(
  interval: string | undefined,
  language: string,
) {
  return interval
    ? translate(singlepageLabels, startupLabels, language, interval)
    : "";
}
