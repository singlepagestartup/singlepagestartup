import {
  protectedWidgetAdminPath,
  type IProtectedWidgetAdminDetail,
  type IProtectedWidgetAdminList,
  type IProtectedWidgetAdminQuery,
  type IProtectedWidgetAdminUpdate,
} from "@sps/rbac/models/subject/sdk/model";
import { privateRequest, type IRequest } from "./private-request";

export function protectedWidgetAdminList(
  props: IRequest & IProtectedWidgetAdminQuery,
) {
  const params = new URLSearchParams();
  if (props.search) params.set("search", props.search);
  if (props.offset !== undefined) params.set("offset", String(props.offset));
  if (props.limit !== undefined) params.set("limit", String(props.limit));
  const path = protectedWidgetAdminPath();
  return privateRequest<IProtectedWidgetAdminList>(
    params.size ? path + "?" + params : path,
    props,
  );
}

export function protectedWidgetAdminDetail(
  props: IRequest & { widgetId: string },
) {
  return privateRequest<IProtectedWidgetAdminDetail>(
    protectedWidgetAdminPath(props.widgetId),
    props,
  );
}

export function updateProtectedWidgetAdmin(
  props: IRequest & { widgetId: string; data: IProtectedWidgetAdminUpdate },
) {
  return privateRequest<IProtectedWidgetAdminDetail>(
    protectedWidgetAdminPath(props.widgetId),
    props,
    "PATCH",
    props.data,
  );
}
