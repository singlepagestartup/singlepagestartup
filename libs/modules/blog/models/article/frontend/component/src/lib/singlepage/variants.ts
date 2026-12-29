import { Component as Hidden } from "@sps/shared-frontend-components/singlepage/hidden";
import { Component as Card } from "./card";
import { Component as PrivateContentDefault } from "./private-content-default";
import { Component as Loading } from "./loading";
import { Component as Find } from "./find";
import { Component as FindById } from "./find-by-id";
import { Component as AdminForm } from "./admin/form";
import { Component as AdminTableRow } from "./admin/table-row";
import { Component as AdminTable } from "./admin/table";
import { Component as AdminSelectInput } from "./admin/select-input";
import { Component as AdminV2TableRow } from "./admin-v2/table-row";
import { Component as AdminV2Table } from "./admin-v2/table";
import { Component as AdminV2SelectInput } from "./admin-v2/select-input";
import { Component as AdminV2Form } from "./admin-v2/form";
import { Component as AdminV2Card } from "./admin-v2/card";
import { Component as AdminV2SidebarItem } from "./admin-v2/sidebar-item";
import { Component as Default } from "./default";
import { Component as OverviewDefault } from "./overview-default";
import { Component as OverviewWithPrivateContentDefault } from "./overview-with-private-content-default";

export const variants = {
  hidden: Hidden,
  card: Card,
  "private-content-default": PrivateContentDefault,
  loading: Loading,
  find: Find,
  "find-by-id": FindById,
  "admin-form": AdminForm,
  "admin-table-row": AdminTableRow,
  "admin-table": AdminTable,
  "admin-select-input": AdminSelectInput,
  "admin-v2-table-row": AdminV2TableRow,
  "admin-v2-table": AdminV2Table,
  "admin-v2-select-input": AdminV2SelectInput,
  "admin-v2-form": AdminV2Form,
  "admin-v2-card": AdminV2Card,
  "admin-v2-sidebar-item": AdminV2SidebarItem,
  default: Default,
  "overview-default": OverviewDefault,
  "overview-with-private-content-default": OverviewWithPrivateContentDefault,
};
