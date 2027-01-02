import { Component as StoreList } from "./store-list";
import { Component as TaskKanban } from "./task-kanban";
import { Component as TaskTable } from "./task-table";
import { Component as TaskDetail } from "./task-detail";
import { Component as StoreForm } from "./store-form";
import { Component as AdminV2Card } from "./admin-v2-card/index";
import { Component as AdminV2Table } from "./admin-v2-table/index";

export const variants = {
  "store-list": StoreList,
  "task-kanban": TaskKanban,
  "task-table": TaskTable,
  "task-detail": TaskDetail,
  "store-form": StoreForm,
  "admin-v2-card": AdminV2Card,
  "admin-v2-table": AdminV2Table,
};
