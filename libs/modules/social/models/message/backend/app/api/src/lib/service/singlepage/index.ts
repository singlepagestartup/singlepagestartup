import { createModule } from "../module";
import { createModules } from "@sps/social/backend/app/api/src/lib/modules";
import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import { CRUDService } from "@sps/shared-backend-api";
import { Table } from "@sps/social/models/message/backend/repository/database";
import type { Repository } from "../../repository";
import { PLACED_ORDER_SUPPORT_MESSAGE_VARIANT } from "@sps/social/models/message/sdk/model";

type Message = typeof Table.$inferSelect;

@injectable()
@injectFromBase()
export class Service extends CRUDService<Message> {
  private onCreated?: (messageId: string) => Promise<void>;

  private onLinked?: (messageId: string) => Promise<void>;

  configureDelivery(listener: {
    created: (messageId: string) => Promise<void>;
    linked: (messageId: string) => Promise<void>;
  }) {
    this.onCreated = listener.created;
    this.onLinked = listener.linked;
  }

  recordLink<T extends { messageId: string }>(write: () => Promise<T>) {
    if (!this.onLinked) return write();
    const linked = this.onLinked;
    return (this.repository as Repository).inTransaction(async () => {
      const row = await write();
      await linked(row.messageId);
      return row;
    });
  }

  private persist(data: Record<string, unknown>) {
    if (!this.onCreated) return super.insert(data);
    const publish = this.onCreated;
    return (this.repository as Repository).inTransaction(async () => {
      const message = await super.insert(data);
      await publish(message.id);
      return message;
    });
  }

  get modules() {
    return this.appAssembly.getOrCreate(createModules);
  }

  get module() {
    return this.appAssembly.getOrCreate(createModule);
  }

  bindWorkReply(id: string, key: string, interaction?: Message["interaction"]) {
    return (this.repository as Repository).bindWorkReply(id, key, interaction);
  }

  updateMetadataIfCurrent(
    props: Parameters<Repository["updateMetadataIfCurrent"]>[0],
  ) {
    this.assertOrdinary(props.before);
    const repository = this.repository as Repository;
    return repository.inTransaction(async () => {
      const message = await repository.updateMetadataIfCurrent(props);
      if (message) {
        await this.onLinked?.(message.id);
      }
      return message;
    });
  }

  updateWorkReplyActions(
    id: string,
    key: string,
    data: Pick<Message, "metadata"> & Partial<Pick<Message, "interaction">>,
  ) {
    return (this.repository as Repository).updateWorkReplyActions(
      id,
      key,
      data,
    );
  }

  createWorkMessage(
    data: Pick<Message, "description"> & {
      metadata?: Message["metadata"];
      interaction?: Message["interaction"];
      sourceSystemId?: string;
    },
  ) {
    return this.persist({
      ...data,
      variant: "customer-work",
      createdAt: new Date(),
    });
  }

  createPlacedOrderSupportMessage(
    data: Pick<Message, "description"> & { sourceSystemId?: string },
  ) {
    return this.persist({
      ...data,
      variant: PLACED_ORDER_SUPPORT_MESSAGE_VARIANT,
    });
  }

  protected override insert(data: Record<string, unknown>) {
    this.assertOrdinary(data);
    return this.persist(data);
  }

  override async update(props: { id: string; data: Partial<Message> }) {
    this.assertOrdinary(props.data);
    await this.assertEditable(props.id);
    const linked = this.onLinked;
    if (
      !linked ||
      (props.data.metadata === undefined &&
        props.data.description === undefined)
    )
      return super.update(props);
    return (this.repository as Repository).inTransaction(async () => {
      const updated = await super.update(props);
      if (updated) await linked(updated.id);
      return updated;
    });
  }

  override async delete(props: { id: string }) {
    await this.assertEditable(props.id);
    return super.delete(props);
  }

  private async assertEditable(id: string) {
    const message = await this.findById({ id });
    if (message) {
      this.assertOrdinary(message);
    }
  }

  private assertOrdinary(data: { variant?: unknown; workReplyKey?: unknown }) {
    if (
      data.variant === "customer-work" ||
      data.variant === PLACED_ORDER_SUPPORT_MESSAGE_VARIANT ||
      data.workReplyKey
    ) {
      throw new Error(
        "Forbidden error. Work conversation messages use the assigned workflow",
      );
    }
  }
}
