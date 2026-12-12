import { Component as Hidden } from "@sps/shared-frontend-components/singlepage/hidden";
import { Component as Card } from "./admin-v2/card";
import { Component as Details } from "./admin-v2/details";
import { Component as SidebarItem } from "./admin-v2/sidebar-item";
import { Component as Table } from "./admin-v2/table";

export const variants = {
  hidden: Hidden,
  "admin-v2-card": Card,
  "admin-v2-details": Details,
  "admin-v2-sidebar-item": SidebarItem,
  "admin-v2-table": Table,
};
