import { sql } from "drizzle-orm";
import * as pgCore from "drizzle-orm/pg-core";
import { fields } from "./fields";

export const moduleName = "sps_bt";
export const table = "cs_to_ms_34z";

const pgTable = pgCore.pgTableCreator((name) => `${moduleName}_${name}`);

export const Table = pgTable(
  table,
  {
    ...fields,
  },
  (link) => [
    pgCore
      .index("bt_channel_message_lookup")
      .on(link.channelId, link.messageId),
    pgCore.index("bt_message_channel_cleanup").on(link.messageId),
    pgCore
      .uniqueIndex("bt_delivery_channel_key")
      .on(link.channelId, link.deliveryKey)
      .where(sql`${link.deliveryKey} is not null`),
    pgCore
      .uniqueIndex("bt_delivery_owner")
      .on(link.messageId)
      .where(sql`${link.deliveryKey} is not null`),
    pgCore
      .index("bt_delivery_pending")
      .on(link.channelId, link.createdAt, link.messageId)
      .where(
        sql`${link.deliveryKey} is not null and ${link.finishedAt} is null`,
      ),
    pgCore
      .index("bt_delivery_leases")
      .on(link.channelId, link.leaseUntil)
      .where(
        sql`${link.deliveryKey} is not null and ${link.finishedAt} is null and ${link.leaseUntil} is not null`,
      ),
    pgCore
      .index("bt_delivery_completed")
      .on(link.channelId, link.finishedAt, link.messageId)
      .where(
        sql`${link.deliveryKey} is not null and ${link.finishedAt} is not null`,
      ),
  ],
);
