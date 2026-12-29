import { Component as Hidden } from "@sps/shared-frontend-components/singlepage/hidden";
import { Component as Find } from "./find";
import { Component as FindById } from "./find-by-id";
import { Component as AdminTableRow } from "./admin/table-row";
import { Component as AdminTable } from "./admin/table";
import { Component as AdminSelectInput } from "./admin/select-input";
import { Component as AdminForm } from "./admin/form";
import { Component as AdminV2TableRow } from "./admin-v2/table-row";
import { Component as AdminV2Table } from "./admin-v2/table";
import { Component as AdminV2SelectInput } from "./admin-v2/select-input";
import { Component as AdminV2Form } from "./admin-v2/form";
import { Component as AdminV2Card } from "./admin-v2/card";
import { Component as AdminV2SidebarItem } from "./admin-v2/sidebar-item";
import { Component as Default } from "./default";
import { Component as OrderListDefault } from "./order/list-default";
import { Component as ProductListDefault } from "./product/list-default";
import { Component as ProductOverviewDefault } from "./product/overview-default";
import { Component as CategoryListDefault } from "./category/list-default";
import { Component as StoreListDefault } from "./store/list-default";
import { Component as CategoryOverviewDefault } from "./category/overview-default";
import { Component as StoreOverviewDefault } from "./store/overview-default";
import { Component as StoreHeaderDefault } from "./store/header-default";

export const variants = {
  "store-header-default": StoreHeaderDefault,
  hidden: Hidden,
  find: Find,
  "find-by-id": FindById,
  "admin-table-row": AdminTableRow,
  "admin-table": AdminTable,
  "admin-select-input": AdminSelectInput,
  "admin-form": AdminForm,
  "admin-v2-table-row": AdminV2TableRow,
  "admin-v2-table": AdminV2Table,
  "admin-v2-select-input": AdminV2SelectInput,
  "admin-v2-form": AdminV2Form,
  "admin-v2-card": AdminV2Card,
  "admin-v2-sidebar-item": AdminV2SidebarItem,
  default: Default,
  "order-list-default": OrderListDefault,
  "product-list-default": ProductListDefault,
  "product-overview-default": ProductOverviewDefault,
  "category-list-default": CategoryListDefault,
  "category-overview-default": CategoryOverviewDefault,
  "store-list-default": StoreListDefault,
  "store-overview-default": StoreOverviewDefault,
};
