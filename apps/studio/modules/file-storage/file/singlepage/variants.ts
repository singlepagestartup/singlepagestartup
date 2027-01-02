import { Component as OrderRecord } from "./order-record";
import { Component as AdminV2Card } from "./admin-v2-card/index";
import { Component as AdminV2Table } from "./admin-v2-table/index";
import { Component as ChatAttachment } from "./chat-attachment/index";
import { Component as OrderDelivery } from "./order-delivery";

export const variants = {
  "order-record": OrderRecord,
  "order-delivery": OrderDelivery,
  "admin-v2-card": AdminV2Card,
  "admin-v2-table": AdminV2Table,
  "chat-attachment": ChatAttachment,
};
