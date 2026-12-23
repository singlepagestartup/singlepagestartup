import type {
  IDiagnosticDetail,
  IDiagnosticPage,
  IDiagnosticQuery,
  IDiagnosticSummary,
} from "@sps/shared-utils/diagnostics";
import type { ReactNode } from "react";

export type Column = keyof IDiagnosticSummary["facets"];
export interface ILogView {
  query: IDiagnosticQuery;
  view: "events" | "routes";
  explicitPeriod: boolean;
  cursors: (string | undefined)[];
  selected?: string;
}

export interface ILogResult<T> {
  data?: T;
  refetch?: () => Promise<unknown>;
  error?: { status?: number; message?: string } | null;
}

export interface IDiagnosticsProps {
  state: ILogView;
  onChange: (state: ILogView) => void;
  summary: ILogResult<IDiagnosticSummary>;
  page: ILogResult<IDiagnosticPage>;
  onRetry: () => void;
  detail: ReactNode;
}

export interface IDetailProps {
  id: string;
  result: ILogResult<IDiagnosticDetail>;
  onClose: () => void;
  onFilter: (field: "requestId" | "subjectId", query: string) => void;
  renderSubject: (id: string) => ReactNode;
  onRelated: (id: string) => void;
  linked?: ReactNode;
  onExit: () => void;
  parent?: string;
}
