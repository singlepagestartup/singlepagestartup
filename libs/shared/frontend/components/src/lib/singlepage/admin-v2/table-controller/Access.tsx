"use client";

import {
  createContext,
  useContext,
  type ComponentType,
  type ReactNode,
} from "react";
import type { ICountProps } from "@sps/shared-frontend-api";

interface IVersion {
  id: string;
  deletedAt: string;
}

export interface IAdminRecordsApi {
  route: string;
  restore: () => { mutateAsync: (input: IVersion) => Promise<unknown> };
  destroy: () => {
    mutateAsync: (input: IVersion & { confirm: true }) => Promise<unknown>;
  };
  findById: (input: { id: string; params: { deleted: "only" } }) => {
    data?: unknown;
    isLoading: boolean;
    isError?: boolean;
  };
  count: (input: { params: ICountProps["params"] }) => {
    data?: number;
    isError?: boolean;
  };
}

export interface IAdminPermissionProps {
  subjectId: string;
  route: string;
  method: "GET" | "POST" | "DELETE";
  children: (allowed: boolean | undefined) => ReactNode;
}

interface IAccess {
  subjectId: string;
  Check: ComponentType<IAdminPermissionProps>;
  Scope?: ComponentType<{ scopeKey: string; children: ReactNode }>;
}

export const AdminRecordAccess = createContext<IAccess | null>(null);
export const DeletedRecords = createContext<IAdminRecordsApi | null>(null);

export function Permission(props: Omit<IAdminPermissionProps, "subjectId">) {
  const access = useContext(AdminRecordAccess);
  if (!access) return props.children(false);
  return (
    <access.Check
      key={access.subjectId}
      subjectId={access.subjectId}
      {...props}
    />
  );
}
