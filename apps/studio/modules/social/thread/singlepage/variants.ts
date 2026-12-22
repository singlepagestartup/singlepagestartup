import { Component as AdminV2Card } from "./admin-v2-card/index";
import { Component as AdminV2Table } from "./admin-v2-table/index";
import { Component as ChatSettings } from "./chat-settings/index";
import { Component as ListDefault } from "./list-default/index";
import { Component as ChatSidebarItem } from "./chat-sidebar-item/index";
import { Component as CustomerWork } from "./customer-work";

export const variants = {
  "customer-work": CustomerWork,
  "admin-v2-card": AdminV2Card,
  "admin-v2-table": AdminV2Table,
  "chat-settings": ChatSettings,
  "list-default": ListDefault,
  "chat-sidebar-item": ChatSidebarItem,
};
