import { Component as MoneyReceipt } from "./money-receipt";
import { Component as MoneyList } from "./money-list";
import { Component as OrderRecord } from "./order-record";
import { Component as AdminV2Card } from "./admin-v2-card/index";
import { Component as AdminV2Table } from "./admin-v2-table/index";

export const variants = {
  "money-receipt": MoneyReceipt,
  "money-list": MoneyList,
  "order-record": OrderRecord,
  "admin-v2-card": AdminV2Card,
  "admin-v2-table": AdminV2Table,
};
