import { Component as StoreListRow } from "./store-list-row";
import { Component as Hidden } from "@sps/shared-frontend-components/singlepage/hidden";
import { Component as PurchaseDefault } from "./purchase-default";
import { Component as OrdersToProductsQuantityDefault } from "./orders-to-products/quantity/default";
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
import { Component as Create } from "./create";
import { Component as Delete } from "./delete";
import { Component as CartCardDefault } from "./cart-card-default";
import { Component as CartDefault } from "./cart-default";
import { Component as FormFieldDefault } from "./form-field-default";

export const variants = {
  "store-list-row": StoreListRow,
  hidden: Hidden,
  "purchase-default": PurchaseDefault,
  "orders-to-products-quantity-default": OrdersToProductsQuantityDefault,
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
  create: Create,
  delete: Delete,
  "cart-default": CartDefault,
  "cart-card-default": CartCardDefault,
  "form-field-default": FormFieldDefault,
};
