import { Component as CustomerOrderLine } from "./customer-order-line";
import { Component as OrderLineTitle } from "./order-line-title";
import { Component as Hidden } from "@sps/shared-frontend-components/singlepage/hidden";
import { Component as Loading } from "./loading";
import { Component as Gallery } from "./gallery";
import { Component as CartDefault } from "./cart/default";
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
import { Component as Default } from "./default";
import { Component as OverviewDefault } from "./overview-default";
import { Component as PriceDefault } from "./price-default";
import { Component as CurrencyToggleGroupDefault } from "./currency/toggle-group-default";
import { Component as AdminV2SidebarItem } from "./admin-v2/sidebar-item";
import { Component as AdminV2Card } from "./admin-v2/card";

export const variants = {
  "customer-order-line": CustomerOrderLine,
  "order-line-title": OrderLineTitle,
  hidden: Hidden,
  loading: Loading,
  gallery: Gallery,
  "cart-default": CartDefault,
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
  default: Default,
  "overview-default": OverviewDefault,
  "price-default": PriceDefault,
  "currency-toggle-group-default": CurrencyToggleGroupDefault,
  "admin-v2-sidebar-item": AdminV2SidebarItem,
  "admin-v2-card": AdminV2Card,
};
