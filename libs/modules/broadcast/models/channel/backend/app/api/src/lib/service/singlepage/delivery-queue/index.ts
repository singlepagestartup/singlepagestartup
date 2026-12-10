import { randomUUID } from "node:crypto";
import type {
  IEnqueueMessage,
  IDeliveryOwner,
  DeliveryRepository,
} from "../../../repository/delivery";

export type IDeliveryState = Awaited<
  ReturnType<DeliveryRepository["deliveryStates"]>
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
  constructor(private readonly repository: DeliveryRepository) {}

  async publish(message: IEnqueueMessage) {
    if (!message.key.trim()) {
      throw new Error("Validation error. A delivery key is required");
    }
    return this.repository.publishDelivery(message);
  }

  states(channelId: string, keys: string[]) {
    return this.repository.deliveryStates(channelId, keys);
  }

  nextDeliveryDelay(channelId: string, concurrency: number) {
    this.positiveInteger(concurrency);
    return this.repository.nextDeliveryDelay(channelId, concurrency);
  }

  async reserve(props: IReserve) {
    this.positiveInteger(props.concurrency);
    this.positiveInteger(props.leaseSeconds);
    const reserved = await this.repository.withDeliveryQueue(
      props.channelId,
      async (now) => {
        const active = await this.repository.activeDeliveryCount(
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
          const ready = await this.repository.readyDeliveries(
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
          const message = await this.repository.reserveDelivery(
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
    return this.repository.waitForUpdate(owner);
  }

  // A prerequisite that arrived after a pending-only acknowledgement can wake the
  // original delivery. A job that ran to completion keeps its receipt.
  resumeUnstarted(channelId: string, key: string) {
    return this.repository.resumeUnstarted(channelId, key);
  }

  start(owner: IDeliveryOwner) {
    return this.repository.startDelivery(owner);
  }

  renew(owner: IDeliveryOwner, seconds: number) {
    this.positiveInteger(seconds);
    return this.repository.renewDelivery(owner, seconds);
  }

  acknowledge(owner: IDeliveryOwner, payload?: string, pendingOnly = false) {
    return this.repository.acknowledgeDelivery(owner, payload, pendingOnly);
  }

  checkpoint(owner: IDeliveryOwner, payload: string) {
    return this.repository.checkpointDelivery(owner, payload);
  }

  release(owner: IDeliveryOwner) {
    return this.repository.releaseDelivery(owner);
  }

  async removeCompleted(channelId: string, before: Date, limit: number) {
    this.positiveInteger(limit);
    const removedMessages = await this.repository.removeCompleted(
      channelId,
      before,
      limit,
    );

    return removedMessages.length;
  }

  owns(owner: IDeliveryOwner) {
    return this.repository.ownsDelivery(owner);
  }

  async removeExpired(channelId: string, before: Date, limit: number) {
    this.positiveInteger(limit);
    const removed = await this.repository.removeExpiredDeliveries(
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
