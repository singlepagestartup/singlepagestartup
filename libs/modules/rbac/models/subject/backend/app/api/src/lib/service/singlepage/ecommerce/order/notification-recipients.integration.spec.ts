import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { KV_PROVIDER } from "@sps/shared-utils";
import { Provider as KvProvider } from "@sps/providers-kv";
import {
  createAppAssembly,
  withConsistencyDatabase,
} from "@sps/shared-backend-api";
import {
  getDrizzle,
  getPostgresClient,
  resetPostgresClient,
} from "@sps/shared-backend-database-config";
import { Table as ChannelMessage } from "@sps/broadcast/relations/channels-to-messages/backend/repository/database";
import { configureSubjectRecordAccess } from "../../../../bootstrap";
import { Service, type IPaidFulfillmentEffect } from "./proceed";

afterAll(async () => {
  await getPostgresClient().end();
  resetPostgresClient();
  const kv = new KvProvider({ type: KV_PROVIDER }).client;
  if (kv.client && "disconnect" in kv.client) {
    kv.client.disconnect();
  }
});

it.each(["stop after admin delivery", "admin enqueue failure"] as const)(
  "recovers only unfinished order notifications after %s",
  async (failure) => {
    const rollback = new Error("Rollback order notification fixtures");
    await expect(
      getDrizzle({}).transaction((tx) =>
        withConsistencyDatabase(tx, async () => {
          const subject = configureSubjectRecordAccess(createAppAssembly());
          const { order } = subject.modules.ecommerce;
          const { channel } = subject.modules.broadcast;
          const { notification } = subject.modules.notification;

          async function recipient(
            contact:
              { email: string } | { provider: "telegram"; account: string },
          ) {
            const user = await subject.create({ data: { slug: randomUUID() } });
            const identity = await subject.module.identity.create({
              data: contact,
            });
            await subject.module.subjectsToIdentities.create({
              data: { subjectId: user.id, identityId: identity.id },
            });
            return user.id;
          }
          const chat = String(Date.now());
          const email = randomUUID() + "@example.test";
          const admin = await recipient({
            provider: "telegram",
            account: chat,
          });
          const secondChat = chat + "1";
          const secondAdmin = await recipient({
            provider: "telegram",
            account: secondChat,
          });
          const owner = await recipient({ email });
          const paid = await order.repository.insert({
            type: "history",
            status: "paid",
            comment: "original",
          });
          await subject.module.subjectsToEcommerceModuleOrders.create({
            data: { subjectId: owner, ecommerceModuleOrderId: paid.id },
          });
          const effect: IPaidFulfillmentEffect = {
            accepted: true,
            orderId: paid.id,
            subscriptionCancellationOrderIds: [],
          };
          await order.repository.updateFirstByField("id", paid.id, {
            status: "approving",
          });
          await order.paymentEffects.enqueueNotification(paid.id, "approving");

          async function state(slug: string, key: string) {
            const [row] = await channel.find({
              params: {
                filters: {
                  and: [{ column: "slug", method: "eq", value: slug }],
                },
              },
            });
            const [job] = await channel.queue.states(row.id, [key]);
            return job;
          }
          const progress = () =>
            state("ecommerce-order-payment-effects", "notification:" + paid.id);
          const messages = (value: string) =>
            notification.find({
              params: {
                filters: { and: [{ column: "reciever", method: "eq", value }] },
              },
            });
          const attempts: string[] = [];
          class Worker extends Service {
            protected override async getAdminNotificationSubjectIds() {
              return [admin, secondAdmin];
            }
            override async getExtendedEcommerceModuleOrderById({
              id,
            }: {
              id: string;
            }) {
              const current = await this.modules.ecommerce.order.findById({
                id,
              });
              if (!current) {
                throw new Error("Missing test order");
              }
              return {
                ...current,
                checkoutAttributesByCurrency: {
                  amount: 10,
                  type: "one_off" as const,
                },
                ordersToBillingModuleCurrencies: [],
                ordersToBillingModulePaymentIntents: [],
                ordersToFileStorageModuleFiles: [],
                ordersToProducts: [],
              };
            }
          }
          function worker(first = false) {
            const actor = configureSubjectRecordAccess(createAppAssembly());
            return new Worker({
              module: actor.module,
              modules: actor.modules,
              repository: actor.repository,
              ecommerceProductCheckout: async () => undefined,
              notify: async (input) => {
                attempts.push(input.subjectId);
                const result = await actor.notify(input);
                if (
                  first &&
                  input.subjectId === admin &&
                  failure === "admin enqueue failure"
                ) {
                  throw new Error("Failed before committing the admin job");
                }
                return result;
              },
            });
          }
          const first = worker(true);
          const stop = failure === "stop after admin delivery";
          const transport = jest
            .spyOn(notification, "sendNow")
            .mockImplementation(async ({ id }) => {
              return notification.updateDelivery({
                id,
                data: { status: "sent" },
              });
            });
          if (stop) {
            jest
              .spyOn(first, "notifyOrderOwner")
              .mockImplementationOnce(async () => {
                // The independent Notification worker can send the first committed job
                // before the order processor gets to the next recipient.
                const [message] = await messages(chat);
                await notification.send({ id: message.id });
                throw new Error(
                  "Order processor stopped before buyer scheduling",
                );
              });
          }
          await first.dispatchPaidEffects(effect);
          expect(await messages(chat)).toHaveLength(stop ? 1 : 0);
          expect(await messages(secondChat)).toHaveLength(1);
          expect(await messages(email)).toHaveLength(stop ? 0 : 1);
          if (stop) {
            expect((await messages(chat))[0].status).toBe("sent");
          }
          const interrupted = await progress();
          expect(interrupted.finishedAt).toBeNull();
          await tx
            .update(ChannelMessage)
            .set({ leaseUntil: new Date(0) })
            .where(eq(ChannelMessage.receipt, interrupted.receipt!));
          await order.repository.updateFirstByField("id", paid.id, {
            status: "delivering",
            comment: "changed",
          });
          attempts.length = 0;
          const next = worker();
          await next.dispatchPaidEffects(effect);
          expect((await progress()).finishedAt).toBeTruthy();
          expect(new Set(attempts)).toEqual(new Set([stop ? owner : admin]));
          await next.dispatchPaidEffects(effect);
          const admins = await messages(chat);
          const buyers = await messages(email);
          expect(admins).toHaveLength(1);
          expect(await messages(secondChat)).toMatchObject([
            { data: { comment: "original" } },
          ]);
          expect(buyers).toHaveLength(1);
          expect(admins[0].data).toMatchObject({
            comment: stop ? "original" : "changed",
          });
          expect(buyers[0].data).toMatchObject({
            comment: stop ? "changed" : "original",
            ecommerce: { order: { status: "approving" } },
          });
          expect(
            await state("notification-delivery", buyers[0].id),
          ).toBeDefined();
          await notification.send({ id: buyers[0].id });
          await notification.send({ id: buyers[0].id });
          expect((await messages(email))[0].status).toBe("sent");
          expect(transport).toHaveBeenCalledTimes(stop ? 2 : 1);
          throw rollback;
        }),
      ),
    ).rejects.toBe(rollback);
  },
  30000,
);
