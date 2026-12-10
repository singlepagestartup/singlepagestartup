export const STORE_EMPLOYEE_TRAINING_KEY_PREFIX = "store-employee-training:";

export function isStoreEmployeeTraining(openingKey?: string | null) {
  return Boolean(openingKey?.startsWith(STORE_EMPLOYEE_TRAINING_KEY_PREFIX));
}
export type TTaskStatus = "active" | "waiting" | "closed";
export type TTaskAssigneeKind = "human" | "ai";
export type TTaskTimerKind = "reminder" | "deadline";

export interface ITaskTimer {
  key: string;
  kind: TTaskTimerKind;
  number: number;
}
