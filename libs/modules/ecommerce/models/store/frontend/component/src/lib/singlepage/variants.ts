import { Component as Service } from "./service";
import { Component as Delivery } from "./delivery";
import { Component as ProductPriceDefault } from "./product-price-default";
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
import { Component as Primary, variant as primaryVariant } from "./primary";
import { Component as OverviewDefault } from "./overview-default";

import { Component as HeaderDefault } from "./header-default";

export const variants = {
  "header-default": HeaderDefault,
  "product-price-default": ProductPriceDefault,
  service: Service,
  delivery: Delivery,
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
  [primaryVariant]: Primary,
  default: Default,
  "overview-default": OverviewDefault,
};
