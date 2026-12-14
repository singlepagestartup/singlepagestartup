import { route } from "./index";

export interface IProtectedWidgetAdminSummary {
  id: string;
  title: Record<string, string>;
  updatedAt: string;
}

export interface IProtectedWidgetAdminList {
  items: IProtectedWidgetAdminSummary[];
  total: number;
}

export interface IProtectedWidgetAdminDetail extends IProtectedWidgetAdminSummary {
  description: Record<string, string>;
  placements: Array<{ id: string; articleId: string; orderIndex: number }>;
}

export interface IProtectedWidgetAdminQuery {
  search?: string;
  offset?: number;
  limit?: number;
}

export interface IProtectedWidgetAdminUpdate {
  title: Record<string, string>;
  description: Record<string, string>;
  expectedUpdatedAt: string;
}

export function protectedWidgetAdminPath(widgetId?: string) {
  const root = `${route}/website-builder-module/protected-widgets`;
  return widgetId === undefined
    ? root
    : `${root}/${encodeURIComponent(widgetId)}`;
}
