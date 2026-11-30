import { translate } from "@sps/shared-configuration";
import singlepageLabels from "./singlepage/status-labels.json";
import startupLabels from "./startup/status-labels.json";

const activeOrderStates = new Set([
  "new",
  "paying",
  "paid",
  "approving",
  "packaging",
  "delivering",
]);

export function orderDisplayStatus(status: string, workState?: string | null) {
  if (workState && activeOrderStates.has(status)) return workState;
  return status === "cancelled" ? "canceled" : status;
}

export function orderStatusLabel(status: string, language: string) {
  return (
    translate(singlepageLabels, startupLabels, language, status) ||
    translate(singlepageLabels, startupLabels, language, "unknown")
  );
}
