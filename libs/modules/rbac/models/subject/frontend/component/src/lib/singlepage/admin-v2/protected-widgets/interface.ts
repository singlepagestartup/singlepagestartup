import type {
  IProtectedWidgetAdminDetail,
  IProtectedWidgetAdminList,
} from "@sps/rbac/models/subject/sdk/model";
import type { ISpsComponentBase } from "@sps/ui-adapter";

export const variant = "admin-v2-protected-widgets" as const;

export interface IComponentProps extends ISpsComponentBase {
  variant: typeof variant;
  isServer: false;
}

export interface IComponentPropsExtended {
  language: string;
  data?: IProtectedWidgetAdminList;
  error: boolean;
  onRetry: () => void;
  search: string;
  onSearch: (search: string) => void;
  offset: number;
  pageSize: number;
  onPage: (offset: number) => void;
  onOpen: (widgetId: string, button: HTMLButtonElement) => void;
}

export interface IDetailProps {
  language: string;
  data: IProtectedWidgetAdminDetail;
  reload: () => Promise<IProtectedWidgetAdminDetail | undefined>;
  onClose: () => void;
  onAccessDenied: () => void;
}
