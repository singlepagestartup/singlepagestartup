import { createModule } from "../module";
import { createModules } from "@sps/social/backend/app/api/src/lib/modules";
import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import { CRUDService } from "@sps/shared-backend-api";
import { Table } from "@sps/social/models/message/backend/repository/database";
import type { Repository } from "../../repository";
import { PLACED_ORDER_SUPPORT_MESSAGE_VARIANT } from "@sps/social/models/message/sdk/model";
import {
  AUDIO_TRANSCRIPTION_LEGACY_METADATA_KEY,
  AUDIO_TRANSCRIPTION_METADATA_KEY,
} from "@sps/shared-utils";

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

  destroyWithChat(id: string) {
    return (this.repository as Repository).destroyOwned(id, (record) => {
      if (this.isWorkMessage(record)) {
        throw new Error(
          "Conflict error. The conversation contains protected work records",
        );
      }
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
    if (
      data.metadata &&
      typeof data.metadata === "object" &&
      !Array.isArray(data.metadata)
    ) {
      return this.persist({
        ...data,
        metadata: this.metadataForWrite(data.metadata),
      });
    }
    return this.persist(data);
  }

  override async update(props: { id: string; data: Partial<Message> }) {
    this.assertOrdinary(props.data);
    await this.assertEditable(props.id);
    const linked = this.onLinked;
    if (
      props.data.metadata === undefined &&
      (!linked || props.data.description === undefined)
    ) {
      return super.update(props);
    }
    const repository = this.repository as Repository;
    return repository.inTransaction(async () => {
      let data = props.data;
      if (data.metadata !== undefined) {
        const current = await repository.lockMetadata(props.id);
        data = {
          ...data,
          metadata: this.metadataForWrite(data.metadata, current),
        };
      }
      const updated = await super.update({ id: props.id, data });
      if (updated) {
        await linked?.(updated.id);
      }
      return updated;
    });
  }

  private metadataForWrite(
    input: object | null,
    current?: Message["metadata"],
  ) {
    const metadata: NonNullable<Message["metadata"]> = { ...input };
    for (const key of [
      AUDIO_TRANSCRIPTION_METADATA_KEY,
      AUDIO_TRANSCRIPTION_LEGACY_METADATA_KEY,
    ]) {
      delete metadata[key];
      if (current && Object.hasOwn(current, key)) {
        metadata[key] = current[key];
      }
    }
    if (input === null && !Object.keys(metadata).length) {
      return null;
    }
    return metadata;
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

  private isWorkMessage(data: { variant?: unknown; workReplyKey?: unknown }) {
    return (
      data.variant === "customer-work" ||
      data.variant === PLACED_ORDER_SUPPORT_MESSAGE_VARIANT ||
      Boolean(data.workReplyKey)
    );
  }

  private assertOrdinary(data: { variant?: unknown; workReplyKey?: unknown }) {
    if (this.isWorkMessage(data)) {
      throw new Error(
        "Forbidden error. Work conversation messages use the assigned workflow",
      );
    }
  }
}
