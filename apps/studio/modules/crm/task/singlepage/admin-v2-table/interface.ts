export type JsonValue =
  null | string | number | boolean | JsonValue[] | { [key: string]: JsonValue };

export interface IRecord {
  id: string;
  createdAt: string;
  updatedAt: string;
  stageId: string;
  status: string;
  expectedEvent: string | null;
  outcome: string | null;
  revision: number;
  assigneeKind: string | null;
  assignmentRevision: number;
  assignmentExpiresAt: string | null;
  waitingRevision: number | null;
  waitingSince: string | null;
  deadlineAt: string | null;
  nextActionAt: string | null;
  timer: JsonValue | null;
  openingKey: string;
  openingDigest: string;
  deletedAt: string | null;
}

export const variant = "admin-v2-table";
export interface IComponentProps {
  variant?: typeof variant;
  empty?: boolean;
}
export interface IComponentPropsExtended extends IComponentProps {}
