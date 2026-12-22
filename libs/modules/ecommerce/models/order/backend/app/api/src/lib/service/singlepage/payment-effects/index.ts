import { logger } from "@sps/backend-utils";
import { createHash } from "node:crypto";
import {
  consistencyContext,
  withConsistencyTransaction,
} from "@sps/shared-backend-api";
import { z } from "zod";
import type { Service as Order } from "..";

const channelSlug = "ecommerce-order-payment-effects";
const leaseSeconds = 120;
const concurrency = 32;
const historyMs = 7 * 24 * 60 * 60 * 1000;
const cleanupLimit = 100;

const effectSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("receipt"), orderId: z.uuid() }),
  z.object({
    kind: z.literal("notification"),
    orderId: z.uuid(),
    status: z.string().min(1),
    scheduled: z.array(z.string()),
  }),
]);

type PaymentEffect = z.infer<typeof effectSchema>;
type Queue = Order["modules"]["broadcast"]["channel"]["queue"];
type Job = Awaited<ReturnType<Queue["reserve"]>>[number];
export interface IOrderNotificationEffect {
  orderId: string;
  status: string;
  enqueueOnce<T>(
    key: string,
    enqueue: () => Promise<T>,
  ): Promise<T | undefined>;
}

type DeliverNotification = (effect: IOrderNotificationEffect) => Promise<void>;

function effectKey(kind: PaymentEffect["kind"], orderId: string) {
  return `${kind}:${orderId}`;
}

export class OrderPaymentEffects {
  constructor(private readonly order: Order) {}

  enqueueReceipt(orderId: string) {
    return this.enqueue({ kind: "receipt", orderId });
  }

  enqueueNotification(orderId: string, status: string) {
    return this.enqueue({
      kind: "notification",
      orderId,
      status,
      scheduled: [],
    });
  }

  private async findChannel() {
    const [existing] = await this.order.modules.broadcast.channel.find({
      params: {
        filters: {
          and: [{ column: "slug", method: "eq", value: channelSlug }],
        },
        limit: 1,
      },
    });
    return existing;
  }

  private async enqueue(effect: PaymentEffect) {
    if (!consistencyContext.getStore()?.database) {
      throw new Error(
        "Internal error. Order payment effects require a transaction",
      );
    }
    const { channel } = this.order.modules.broadcast;
    let existing = await this.findChannel();
    if (!existing) {
      existing = await channel.repository.withPushLock(
        channelSlug,
        async () => {
          const found = await this.findChannel();
          if (found) {
            return found;
          }
          return channel.create({
            data: { slug: channelSlug, title: channelSlug },
          });
        },
      );
    }
    await channel.queue.publish({
      channelId: existing.id,
      key: effectKey(effect.kind, effect.orderId),
      payload: JSON.stringify(effect),
    });
  }

  async recoverReceipt(orderId: string) {
    const channel = await this.findChannel();
    if (!channel) {
      return;
    }
    const [job] = await this.reserve(channel.id, [
      effectKey("receipt", orderId),
    ]);
    if (!job) {
      return;
    }
    try {
      await this.deliver(job);
    } catch {
      await this.order.modules.broadcast.channel.queue
        .release(job)
        .catch((releaseError) => {
          logger.error("Failed to release order receipt delivery", {
            orderId,
            error: releaseError,
          });
        });
      // Payment is committed. A failed render must not invite another charge.
      logger.warn({
        event: "ecommerce.order-receipt.delivery-deferred",
        orderId,
      });
    }
  }

  async drain(props: {
    orderIds?: string[];
    deliverNotification: DeliverNotification;
  }) {
    const channel = await this.findChannel();
    if (!channel) {
      return;
    }
    const keys = props.orderIds?.flatMap((id) => [
      effectKey("receipt", id),
      effectKey("notification", id),
    ]);
    const jobs = await this.reserve(channel.id, keys);
    const deliver = async (job: Job) => {
      try {
        await this.deliver(job, props.deliverNotification);
      } catch (error) {
        logger.error("Order payment follow-up is pending", {
          key: job.key,
          error,
        });
      }
    };
    await Promise.all(
      jobs.filter((job) => job.key.startsWith("receipt:")).map(deliver),
    );
    await Promise.all(
      jobs.filter((job) => !job.key.startsWith("receipt:")).map(deliver),
    );
    if (!props.orderIds) {
      await this.order.modules.broadcast.channel.queue.removeCompleted(
        channel.id,
        new Date(Date.now() - historyMs),
        cleanupLimit,
      );
    }
  }

  private reserve(channelId: string, keys?: string[]) {
    return this.order.modules.broadcast.channel.queue.reserve({
      channelId,
      concurrency,
      leaseSeconds,
      orderByLastAttempt: true,
      ...(keys && {
        schedule: {
          keys,
          select: (states, now) =>
            states
              .filter(
                ({ finishedAt, leaseUntil }) =>
                  !finishedAt && (!leaseUntil || leaseUntil <= now),
              )
              .sort(
                (a, b) =>
                  (a.claimedAt ?? a.createdAt).getTime() -
                  (b.claimedAt ?? b.createdAt).getTime(),
              )
              .flatMap(({ key, receipt }) =>
                key ? [{ key, previous: receipt }] : [],
              ),
        },
      }),
    });
  }

  private async deliver(job: Job, deliverNotification?: DeliverNotification) {
    const queue = this.order.modules.broadcast.channel.queue;
    if (!(await queue.start(job))) {
      return;
    }
    const effect = effectSchema.parse(JSON.parse(job.payload));
    if (job.key !== effectKey(effect.kind, effect.orderId)) {
      throw new Error(
        "Internal error. Order payment effect key does not match its payload",
      );
    }
    const order = await this.order.findById({ id: effect.orderId });
    if (order && effect.kind === "receipt") {
      await this.order.receipts.issue(order);
    } else if (order && effect.kind === "notification") {
      if (!deliverNotification) {
        return;
      }
      const [receipt] = await queue.states(job.channelId, [
        effectKey("receipt", order.id),
      ]);
      if (receipt && !receipt.finishedAt) {
        return;
      }
      const scheduled = new Set(effect.scheduled);
      await deliverNotification({
        orderId: effect.orderId,
        status: effect.status,
        enqueueOnce: async (key, enqueue) => {
          const part = createHash("sha256").update(key).digest("hex");
          if (scheduled.has(part)) {
            return;
          }
          // The notification and its checkpoint must commit together. Losing
          // this lease rolls back both, even if a new worker already started.
          const result = await withConsistencyTransaction(
            this.order.repository.db,
            async () => {
              const payload = JSON.stringify({
                ...effect,
                scheduled: [...scheduled, part],
              });
              if (!(await queue.checkpoint(job, payload))) {
                throw new Error(
                  "Conflict error. Order notification lease lost",
                );
              }
              return enqueue();
            },
          );
          scheduled.add(part);
          return result;
        },
      });
    }
    await queue.acknowledge(job);
  }
}
