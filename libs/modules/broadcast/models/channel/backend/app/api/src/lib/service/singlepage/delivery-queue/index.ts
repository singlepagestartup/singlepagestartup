import type { Service as ChannelService } from "../index";
import { randomUUID } from "node:crypto";
import type {
  IEnqueueMessage,
  IDeliveryOwner,
} from "@sps/broadcast/relations/channels-to-messages/backend/app/api/src/lib/service";

export type IDeliveryState = Awaited<
  ReturnType<ChannelService["deliveryStates"]>
>[number];
export interface ISelection {
  key: string;
  previous: string | null;
  payload?: (receipt: string) => string;
}
interface IReserve {
  channelId: string;
  concurrency: number;
  leaseSeconds: number;
  // Interleave expired attempts with previously unclaimed messages.
  orderByLastAttempt?: boolean;
  // A recurring consumer may explicitly select a completed message for another run.
  schedule?: {
    keys: string[];
    select: (states: IDeliveryState[], now: Date) => ISelection[];
  };
}

export class Service {
  constructor(private readonly channel: ChannelService) {}

  async publish(message: IEnqueueMessage) {
    if (!message.key.trim()) {
      throw new Error("Validation error. A delivery key is required");
    }
    return this.channel.publishDelivery(message);
  }

  states(channelId: string, keys: string[]) {
    return this.channel.deliveryStates(channelId, keys);
  }

  nextDeliveryDelay(channelId: string, concurrency: number) {
    this.positiveInteger(concurrency);
    return this.channel.module.channelsToMessages.nextDeliveryDelay(
      this.channel.readProjection("delivery_channel"),
      channelId,
      concurrency,
    );
  }

  async reserve(props: IReserve) {
    this.positiveInteger(props.concurrency);
    this.positiveInteger(props.leaseSeconds);
    const reserved = await this.channel.withDeliveryQueue(
      props.channelId,
      async (now) => {
        const active =
          await this.channel.module.channelsToMessages.activeDeliveryCount(
            this.channel.readProjection("delivery_channel"),
            props.channelId,
            now,
          );
        const slots = props.concurrency - active;
        if (slots <= 0) {
          return [];
        }

        let candidates: ISelection[];
        if (props.schedule) {
          const states = await this.states(
            props.channelId,
            props.schedule.keys,
          );
          candidates = props.schedule.select(states, now);
        } else {
          const ready =
            await this.channel.module.channelsToMessages.readyDeliveries(
              this.channel.readProjection("delivery_channel"),
              props.channelId,
              now,
              slots,
              props.orderByLastAttempt,
            );
          candidates = ready.flatMap((row) =>
            row.key ? [{ key: row.key, previous: row.receipt }] : [],
          );
        }

        const result: Array<IDeliveryOwner & { id: string; payload: string }> =
          [];
        const leaseUntil = new Date(now.getTime() + props.leaseSeconds * 1000);
        for (const candidate of candidates) {
          if (result.length >= slots) {
            break;
          }
          const owner = {
            channelId: props.channelId,
            key: candidate.key,
            receipt: randomUUID(),
          };
          const message =
            await this.channel.module.channelsToMessages.reserveDelivery(
              this.channel.readProjection("delivery_channel"),
              owner,
              candidate.previous,
              now,
              leaseUntil,
              candidate.payload?.(owner.receipt),
            );
          if (message) {
            result.push({ ...owner, ...message });
          }
        }
        return result;
      },
    );
    return reserved ?? [];
  }

  // Suspend until an explicit update to this message resumes the same signal.
  waitForUpdate(owner: IDeliveryOwner) {
    return this.channel.module.channelsToMessages.waitForUpdate(
      this.channel.readProjection("delivery_channel"),
      owner,
    );
  }

  // A prerequisite that arrived after a pending-only acknowledgement can wake the
  // original delivery. A job that ran to completion keeps its receipt.
  resumeUnstarted(channelId: string, key: string) {
    return this.channel.module.channelsToMessages.resumeUnstarted(
      this.channel.readProjection("delivery_channel"),
      channelId,
      key,
    );
  }

  start(owner: IDeliveryOwner) {
    return this.channel.module.channelsToMessages.startDelivery(
      this.channel.readProjection("delivery_channel"),
      owner,
    );
  }

  renew(owner: IDeliveryOwner, seconds: number) {
    this.positiveInteger(seconds);
    return this.channel.module.channelsToMessages.renewDelivery(
      this.channel.readProjection("delivery_channel"),
      owner,
      seconds,
    );
  }

  acknowledge(owner: IDeliveryOwner, payload?: string, pendingOnly = false) {
    return this.channel.module.channelsToMessages.acknowledgeDelivery(
      this.channel.readProjection("delivery_channel"),
      owner,
      payload,
      pendingOnly,
    );
  }

  checkpoint(owner: IDeliveryOwner, payload: string) {
    return this.channel.module.channelsToMessages.checkpointDelivery(
      this.channel.readProjection("delivery_channel"),
      owner,
      payload,
    );
  }

  release(owner: IDeliveryOwner) {
    return this.channel.module.channelsToMessages.releaseDelivery(
      this.channel.readProjection("delivery_channel"),
      owner,
    );
  }

  async removeCompleted(channelId: string, before: Date, limit: number) {
    this.positiveInteger(limit);
    const removedMessages =
      await this.channel.module.channelsToMessages.removeCompleted(
        this.channel.readProjection("delivery_channel"),
        channelId,
        before,
        limit,
      );

    return removedMessages.length;
  }

  owns(owner: IDeliveryOwner) {
    return this.channel.module.channelsToMessages.ownsDelivery(
      this.channel.readProjection("delivery_channel"),
      owner,
    );
  }

  async removeExpired(channelId: string, before: Date, limit: number) {
    this.positiveInteger(limit);
    const removed =
      await this.channel.module.channelsToMessages.removeExpiredDeliveries(
        this.channel.readProjection("delivery_channel"),
        channelId,
        before,
        limit,
      );
    return removed.length;
  }

  private positiveInteger(value: number) {
    if (!Number.isSafeInteger(value) || value < 1 || value > 2147483647) {
      throw new Error("Validation error. Expected a positive 32-bit integer");
    }
  }
}
