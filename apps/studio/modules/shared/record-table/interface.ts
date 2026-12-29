import type { ReactNode } from "react";

export interface IRecordTableControls {
  empty?: boolean;
  deleted?: boolean;
  permissions?: "full" | "restore" | "destroy" | "view" | "none";
  outcome?: "success" | "conflict" | "error";
  confirmDestroy?: boolean;
}

export interface IPreviewRecord {
  id: string;
  adminTitle: string;
  slug: string;
  updatedAt: string;
  details: ReactNode;
}

export interface IRecordTableProps extends IRecordTableControls {
  module: string;
  model: string;
  title: string;
  records: IPreviewRecord[];
  relation?: string;
}
