import "reflect-metadata";
import { eq, isNotNull, isNull } from "drizzle-orm";
import { injectFromBase, injectable } from "inversify";
import {
  DatabaseRepository,
  type IReadProjection,
} from "@sps/shared-backend-api";
import { Table } from "@sps/broadcast/relations/channels-to-messages/backend/repository/database";

@injectable()
@injectFromBase()
export class Repository extends DatabaseRepository<typeof Table> {
  deliveryProjection(alias: string) {
    // Queue signals can be hidden from the feed. Keep receipts and leases private.
    return this.scopedProjection(
      alias,
      isNotNull(Table.deliveryKey),
      false,
      null,
      {
        channelId: Table.channelId,
        deliveryKey: Table.deliveryKey,
        createdAt: Table.createdAt,
        finishedAt: Table.finishedAt,
      },
    ) as unknown as IReadProjection<
      Pick<
        typeof Table.$inferSelect,
        "channelId" | "deliveryKey" | "createdAt" | "finishedAt"
      >
    >;
  }

  protected override get readScope() {
    return eq(Table.feedVisible, true);
  }

  protected override get writeScope() {
    return isNull(Table.deliveryKey);
  }
}
