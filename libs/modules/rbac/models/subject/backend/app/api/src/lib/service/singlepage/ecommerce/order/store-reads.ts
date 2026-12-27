import type { Service as Subject } from "../../index";

import { STORE_EMPLOYEE_TRAINING_KEY_PREFIX } from "@sps/crm/models/task/sdk/model";
import {
  and,
  count,
  desc,
  eq,
  exists,
  inArray,
  isNull,
  lte,
  ne,
  notExists,
  notLike,
  notInArray,
  or,
  sql,
  sum,
} from "drizzle-orm";

export class Service {
  private readonly sources;
  constructor(protected readonly subject: Subject) {
    this.sources = {
      actor: subject.readProjection("actor_records"),
      action: subject.module.action.operationProjection("action_records"),
      orderIntent:
        subject.modules.ecommerce.ordersToBillingModulePaymentIntents.readProjection(
          "order_intent_records",
        ),
      paymentIntent: subject.modules.billing.paymentIntent.readProjection(
        "payment_intent_records",
      ),
      intentInvoice:
        subject.modules.billing.paymentIntentsToInvoices.readProjection(
          "intent_invoice_records",
        ),
      invoice:
        subject.modules.billing.invoice.readProjection("invoice_records"),
      subjectOrder:
        subject.module.subjectsToEcommerceModuleOrders.readProjection(
          "subject_order_records",
        ),
      subjectTask: subject.module.subjectsToCrmModuleTasks.readProjection(
        "subject_task_records",
      ),
      crmTask: subject.modules.crm.task.readProjection("crm_task_records"),
      storeFunnel:
        subject.modules.ecommerce.storesToCrmModuleFunnels.readProjection(
          "store_funnel_records",
        ),
      funnelTask: subject.modules.crm.funnelsToTasks.readProjection(
        "funnel_task_records",
      ),
      profile: subject.modules.social.profile.readProjection("profile_records"),
      subjectProfile:
        subject.module.subjectsToSocialModuleProfiles.readProjection(
          "subject_profile_records",
        ),
      ecommerceOrder: subject.modules.ecommerce.order.readProjection(
        "ecommerce_order_records",
      ),
      ecommerceOffer: subject.modules.ecommerce.storesToProducts.readProjection(
        "ecommerce_offer_records",
      ),
      ecommerceOrderLine:
        subject.modules.ecommerce.ordersToProducts.readProjection(
          "ecommerce_order_line_records",
        ),
      orderLineOffer:
        subject.modules.ecommerce.ordersToProductsToStoresToProducts.readProjection(
          "order_line_offer_records",
        ),
      ecommerceStoreOrder:
        subject.modules.ecommerce.storesToOrders.readProjection(
          "ecommerce_store_order_records",
        ),
      crmTaskOffer:
        subject.modules.ecommerce.storesToProductsToCrmModuleTasks.readProjection(
          "crm_task_offer_records",
        ),
      crmTaskOrder:
        subject.modules.ecommerce.ordersToCrmModuleTasks.readProjection(
          "crm_task_order_records",
        ),
    };
  }

  private placedOrderInStore(storeId: string, productId?: string) {
    const storeOrder = this.subject.readQueries
      .select({ id: this.sources.ecommerceStoreOrder.records.id })
      .from(this.sources.ecommerceStoreOrder.records)
      .where(
        and(
          eq(this.sources.ecommerceStoreOrder.records.storeId, storeId),
          eq(
            this.sources.ecommerceStoreOrder.records.orderId,
            this.sources.ecommerceOrder.records.id,
          ),
        ),
      );
    const storeWork = this.subject.readQueries
      .select({ id: this.sources.crmTaskOrder.records.taskId })
      .from(this.sources.crmTaskOrder.records)
      .innerJoin(
        this.sources.crmTaskOffer.records,
        and(
          eq(
            this.sources.crmTaskOffer.records.taskId,
            this.sources.crmTaskOrder.records.taskId,
          ),
        ),
      )
      .innerJoin(
        this.sources.ecommerceOffer.records,
        and(
          eq(
            this.sources.ecommerceOffer.records.id,
            this.sources.crmTaskOffer.records.offerId,
          ),
        ),
      )
      .where(
        and(
          eq(this.sources.ecommerceOffer.records.storeId, storeId),
          productId
            ? eq(this.sources.ecommerceOffer.records.productId, productId)
            : undefined,
          eq(
            this.sources.crmTaskOrder.records.orderId,
            this.sources.ecommerceOrder.records.id,
          ),
        ),
      );

    return and(
      exists(storeOrder),
      or(
        ne(this.sources.ecommerceOrder.records.type, "cart"),
        ne(this.sources.ecommerceOrder.records.status, "new"),
        exists(storeWork),
      ),
    );
  }

  private async trackStoreOrders(storeId: string) {
    const byStore = {
      and: [{ column: "storeId", method: "eq" as const, value: storeId }],
    };
    await this.sources.ecommerceStoreOrder.track(byStore);
    await this.sources.ecommerceOrder.track();
    await this.sources.crmTaskOrder.track();
    await this.sources.crmTaskOffer.track();
    await this.sources.ecommerceOffer.track(byStore);
  }

  private async customerTasks(storeId: string) {
    await Promise.all([
      this.sources.subjectTask.track(),
      this.sources.crmTask.track(),
      this.sources.funnelTask.track(),
      this.sources.storeFunnel.track({
        and: [{ column: "storeId", method: "eq", value: storeId }],
      }),
    ]);
    return this.subject.readQueries
      .select({
        subjectId: this.sources.subjectTask.records.subjectId,
        taskId: this.sources.crmTask.records.id,
      })
      .from(this.sources.subjectTask.records)
      .innerJoin(
        this.sources.crmTask.records,
        and(
          eq(
            this.sources.crmTask.records.id,
            this.sources.subjectTask.records.crmModuleTaskId,
          ),
        ),
      )
      .innerJoin(
        this.sources.funnelTask.records,
        and(
          eq(
            this.sources.funnelTask.records.taskId,
            this.sources.crmTask.records.id,
          ),
        ),
      )
      .innerJoin(
        this.sources.storeFunnel.records,
        and(
          eq(
            this.sources.storeFunnel.records.funnelId,
            this.sources.funnelTask.records.funnelId,
          ),
        ),
      )
      .where(
        and(
          eq(this.sources.subjectTask.records.variant, "customer"),
          eq(this.sources.funnelTask.records.variant, "primary"),
          eq(this.sources.storeFunnel.records.storeId, storeId),
          notLike(
            this.sources.crmTask.records.openingKey,
            `${STORE_EMPLOYEE_TRAINING_KEY_PREFIX}%`,
          ),
        ),
      )
      .as("customer_tasks");
  }

  private async customerOrders(
    storeId: string,
    tasks: Awaited<ReturnType<Service["customerTasks"]>>,
  ) {
    await this.sources.subjectOrder.track();
    const owners = this.subject.readQueries
      .select({
        subjectId: this.sources.subjectOrder.records.subjectId,
        orderId: this.sources.ecommerceOrder.records.id,
      })
      .from(this.sources.subjectOrder.records)
      .innerJoin(
        this.sources.ecommerceOrder.records,
        and(
          eq(
            this.sources.ecommerceOrder.records.id,
            this.sources.subjectOrder.records.ecommerceModuleOrderId,
          ),
        ),
      )
      .where(and(this.placedOrderInStore(storeId)));
    const hasOwner = this.subject.readQueries
      .select({ id: this.sources.subjectOrder.records.id })
      .from(this.sources.subjectOrder.records)
      .where(
        and(
          eq(
            this.sources.subjectOrder.records.ecommerceModuleOrderId,
            this.sources.ecommerceOrder.records.id,
          ),
        ),
      );
    const taskBuyers = this.subject.readQueries
      .select({
        subjectId: tasks.subjectId,
        orderId: this.sources.ecommerceOrder.records.id,
      })
      .from(tasks)
      .innerJoin(
        this.sources.crmTaskOrder.records,
        and(eq(this.sources.crmTaskOrder.records.taskId, tasks.taskId)),
      )
      .innerJoin(
        this.sources.ecommerceOrder.records,
        and(
          eq(
            this.sources.ecommerceOrder.records.id,
            this.sources.crmTaskOrder.records.orderId,
          ),
        ),
      )
      .where(and(this.placedOrderInStore(storeId), notExists(hasOwner)));
    return owners.union(taskBuyers).as("customer_orders");
  }

  async storeCustomers(input: {
    storeId: string;
    customerId?: string;
    search?: string;
    offset: number;
    limit: number;
  }) {
    const { storeId, customerId, search, offset, limit } = input;
    await Promise.all([
      this.trackStoreOrders(storeId),
      this.sources.actor.track(),
      this.sources.subjectProfile.track(),
      this.sources.profile.track(),
    ]);
    const tasks = await this.customerTasks(storeId);
    const orders = await this.customerOrders(storeId, tasks);
    const ids = this.subject.readQueries
      .select({ id: tasks.subjectId })
      .from(tasks)
      .union(
        this.subject.readQueries.select({ id: orders.subjectId }).from(orders),
      )
      .as("buyers");
    const profile = this.subject.readQueries
      .select({
        title: this.sources.profile.records.title,
        subtitle: this.sources.profile.records.subtitle,
        slug: this.sources.profile.records.slug,
      })
      .from(this.sources.subjectProfile.records)
      .innerJoin(
        this.sources.profile.records,
        and(
          eq(
            this.sources.profile.records.id,
            this.sources.subjectProfile.records.socialModuleProfileId,
          ),
        ),
      )
      .where(
        and(
          eq(
            this.sources.subjectProfile.records.subjectId,
            this.sources.actor.records.id,
          ),
          inArray(this.sources.subjectProfile.records.variant, [
            "default",
            "telegram",
          ]),
        ),
      )
      .orderBy(
        sql`case when ${this.sources.subjectProfile.records.variant} = 'default' then 0 else 1 end`,
        this.sources.subjectProfile.records.createdAt,
        this.sources.subjectProfile.records.id,
      )
      .limit(1)
      .as("buyer_profile");
    const matches = search
      ? or(
          sql`strpos(lower(${this.sources.actor.records.slug}),lower(${search})) > 0`,
          sql`strpos(lower(${profile.slug}),lower(${search})) > 0`,
          sql`exists (select 1 from jsonb_each_text(${profile.title}) as t where strpos(lower(t.value),lower(${search})) > 0)`,
        )
      : undefined;
    const buyers = this.subject.readQueries
      .select({
        subjectId: this.sources.actor.records.id,
        subjectSlug: sql<string>`${this.sources.actor.records.slug}`.as(
          "subject_slug",
        ),
        profileSlug: profile.slug,
        title: profile.title,
        subtitle: profile.subtitle,
      })
      .from(ids)
      .innerJoin(
        this.sources.actor.records,
        and(eq(this.sources.actor.records.id, ids.id)),
      )
      .leftJoinLateral(profile, sql`true`)
      .where(
        and(
          customerId
            ? eq(this.sources.actor.records.id, customerId)
            : undefined,
          matches,
        ),
      )
      .as("store_buyers");
    const orderCounts = this.subject.readQueries
      .select({ subjectId: orders.subjectId, qty: count().as("qty") })
      .from(orders)
      .groupBy(orders.subjectId)
      .as("order_counts");
    const [items, [summary]] = await Promise.all([
      this.subject.readQueries
        .select({
          subjectId: buyers.subjectId,
          subjectSlug: buyers.subjectSlug,
          profileSlug: buyers.profileSlug,
          title: buyers.title,
          subtitle: buyers.subtitle,
          orderCount: sql<number>`coalesce(${orderCounts.qty},0)`.mapWith(
            Number,
          ),
        })
        .from(buyers)
        .leftJoin(orderCounts, eq(orderCounts.subjectId, buyers.subjectId))
        .orderBy(buyers.subjectSlug, buyers.subjectId)
        .offset(offset)
        .limit(limit),
      this.subject.readQueries.select({ total: count() }).from(buyers),
    ]);
    return { items, total: summary.total };
  }

  async storeOrderCount(storeId: string) {
    await this.trackStoreOrders(storeId);
    const [row] = await this.subject.readQueries
      .select({ count: count() })
      .from(this.sources.ecommerceOrder.records)
      .where(and(this.placedOrderInStore(storeId)));
    return row.count;
  }

  async storeOrder(storeId: string, orderId: string) {
    await this.trackStoreOrders(storeId);
    const [order] = await this.subject.readQueries
      .select({
        id: this.sources.ecommerceOrder.records.id,
        status: this.sources.ecommerceOrder.records.status,
        createdAt: this.sources.ecommerceOrder.records.createdAt,
      })
      .from(this.sources.ecommerceOrder.records)
      .where(
        and(
          eq(this.sources.ecommerceOrder.records.id, orderId),
          this.placedOrderInStore(storeId),
        ),
      );
    return order;
  }

  async storeOrders(input: {
    customerId?: string;
    storeId: string;
    offset: number;
    limit: number;
    search?: string;
  }) {
    const { storeId, offset, limit, search, customerId } = input;
    await this.trackStoreOrders(storeId);
    let customerScope;
    if (customerId) {
      const tasks = await this.customerTasks(storeId);
      const orders = await this.customerOrders(storeId, tasks);
      customerScope = inArray(
        this.sources.ecommerceOrder.records.id,
        this.subject.readQueries
          .select({ id: orders.orderId })
          .from(orders)
          .where(eq(orders.subjectId, customerId)),
      );
    }
    const visible = and(
      this.placedOrderInStore(storeId),
      customerScope,
      search
        ? sql`strpos(${this.sources.ecommerceOrder.records.id}::text, lower(${search})) > 0`
        : undefined,
    );
    const [items, [row]] = await Promise.all([
      this.subject.readQueries
        .select({
          id: this.sources.ecommerceOrder.records.id,
          type: this.sources.ecommerceOrder.records.type,
          status: this.sources.ecommerceOrder.records.status,
          createdAt: this.sources.ecommerceOrder.records.createdAt,
        })
        .from(this.sources.ecommerceOrder.records)
        .where(and(visible))
        .orderBy(
          desc(this.sources.ecommerceOrder.records.createdAt),
          desc(this.sources.ecommerceOrder.records.id),
        )
        .limit(limit)
        .offset(offset),
      this.subject.readQueries
        .select({ total: count() })
        .from(this.sources.ecommerceOrder.records)
        .where(and(visible)),
    ]);
    return { items, total: row.total };
  }

  async storeCatalogProductOrders(input: {
    storeId: string;
    productId: string;
    offset: number;
    limit: number;
  }) {
    const { storeId, productId, offset, limit } = input;
    const byStore = {
      and: [{ column: "storeId", method: "eq" as const, value: storeId }],
    };
    const byProduct = {
      and: [{ column: "productId", method: "eq" as const, value: productId }],
    };
    await this.sources.ecommerceStoreOrder.track();
    await this.sources.ecommerceOrderLine.track(byProduct);
    await this.sources.orderLineOffer.track();
    await this.sources.ecommerceOffer.track(byStore);
    await this.sources.ecommerceOrder.track();
    await this.sources.crmTaskOrder.track();
    await this.sources.crmTaskOffer.track();

    const otherStoreOrder = this.subject.readQueries
      .select({ id: this.sources.ecommerceStoreOrder.records.id })
      .from(this.sources.ecommerceStoreOrder.records)
      .where(
        and(
          ne(this.sources.ecommerceStoreOrder.records.storeId, storeId),
          eq(
            this.sources.ecommerceStoreOrder.records.orderId,
            this.sources.ecommerceOrder.records.id,
          ),
        ),
      );
    const selectedOffers = this.subject.readQueries
      .selectDistinct({
        lineId: this.sources.orderLineOffer.records.orderLineId,
        offerId: this.sources.orderLineOffer.records.offerId,
      })
      .from(this.sources.orderLineOffer.records)
      .where(and(eq(this.sources.orderLineOffer.records.variant, "selected")))
      .as("selected_offers");
    const orders = await this.subject.readQueries
      .select({
        id: this.sources.ecommerceOrder.records.id,
        type: this.sources.ecommerceOrder.records.type,
        status: this.sources.ecommerceOrder.records.status,
        createdAt: this.sources.ecommerceOrder.records.createdAt,
        quantity: sum(this.sources.ecommerceOrderLine.records.quantity).mapWith(
          Number,
        ),
      })
      .from(this.sources.ecommerceOrder.records)
      .innerJoin(
        this.sources.ecommerceOrderLine.records,
        and(
          eq(
            this.sources.ecommerceOrderLine.records.orderId,
            this.sources.ecommerceOrder.records.id,
          ),
        ),
      )
      .leftJoin(
        selectedOffers,
        eq(selectedOffers.lineId, this.sources.ecommerceOrderLine.records.id),
      )
      .leftJoin(
        this.sources.ecommerceOffer.records,
        and(eq(this.sources.ecommerceOffer.records.id, selectedOffers.offerId)),
      )
      .where(
        and(
          this.placedOrderInStore(storeId, productId),
          eq(this.sources.ecommerceOrderLine.records.productId, productId),
          or(
            eq(this.sources.ecommerceOffer.records.storeId, storeId),
            and(isNull(selectedOffers.offerId), notExists(otherStoreOrder)),
          ),
        ),
      )
      .groupBy(
        this.sources.ecommerceOrder.records.id,
        this.sources.ecommerceOrder.records.type,
        this.sources.ecommerceOrder.records.status,
        this.sources.ecommerceOrder.records.createdAt,
      )
      .orderBy(
        desc(this.sources.ecommerceOrder.records.createdAt),
        desc(this.sources.ecommerceOrder.records.id),
      )
      .limit(limit)
      .offset(offset);
    return orders;
  }

  async purchaseRetentionCandidates(input: {
    type: string;
    settled: string[];
    inactiveBefore: Date;
    limit: number;
    id?: string;
  }) {
    for (const table of [
      this.sources.action,
      this.sources.ecommerceOrder,
      this.sources.orderIntent,
      this.sources.paymentIntent,
      this.sources.intentInvoice,
      this.sources.invoice,
    ]) {
      await table.track();
    }
    const unresolved = this.subject.readQueries
      .select({ id: this.sources.orderIntent.records.id })
      .from(this.sources.orderIntent.records)
      .innerJoin(
        this.sources.paymentIntent.records,
        eq(
          this.sources.paymentIntent.records.id,
          this.sources.orderIntent.records.billingModulePaymentIntentId,
        ),
      )
      .leftJoin(
        this.sources.intentInvoice.records,
        eq(
          this.sources.intentInvoice.records.paymentIntentId,
          this.sources.paymentIntent.records.id,
        ),
      )
      .leftJoin(
        this.sources.invoice.records,
        eq(
          this.sources.invoice.records.id,
          this.sources.intentInvoice.records.invoiceId,
        ),
      )
      .where(
        and(
          eq(
            this.sources.orderIntent.records.orderId,
            this.sources.ecommerceOrder.records.id,
          ),
          or(
            notInArray(this.sources.paymentIntent.records.status, [
              "succeeded",
              "failed",
              "canceled",
            ]),
            inArray(this.sources.invoice.records.status, ["open", "draft"]),
          ),
        ),
      );
    return this.subject.readQueries
      .select({
        id: this.sources.action.records.id,
        orderId: this.sources.ecommerceOrder.records.id,
        status: this.sources.ecommerceOrder.records.status,
      })
      .from(this.sources.action.records)
      .leftJoin(
        this.sources.ecommerceOrder.records,
        sql`${this.sources.ecommerceOrder.records.id}::text = ${this.sources.action.records.payload}->>'ecommerceModuleOrderId'`,
      )
      .where(
        and(
          eq(this.sources.action.records.variant, "operation"),
          eq(sql`${this.sources.action.records.payload}->>'type'`, input.type),
          isNull(this.sources.action.records.expiresAt),
          input.id ? eq(this.sources.action.records.id, input.id) : undefined,
          or(
            isNull(this.sources.ecommerceOrder.records.id),
            inArray(this.sources.ecommerceOrder.records.status, input.settled),
            and(
              lte(this.sources.action.records.updatedAt, input.inactiveBefore),
              lte(
                this.sources.ecommerceOrder.records.updatedAt,
                input.inactiveBefore,
              ),
            ),
          ),
          notExists(unresolved),
        ),
      )
      .orderBy(
        this.sources.action.records.updatedAt,
        this.sources.action.records.id,
      )
      .limit(input.limit);
  }
}
