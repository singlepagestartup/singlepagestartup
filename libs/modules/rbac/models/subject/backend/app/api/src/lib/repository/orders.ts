import { activeRecord, trackRepositoryRead } from "@sps/shared-backend-api";
import { Table } from "@sps/rbac/models/subject/backend/repository/database";
import {
  Table as Action,
  operationVariant,
} from "@sps/rbac/models/action/backend/repository/database";
import { Table as OrderIntent } from "@sps/ecommerce/relations/orders-to-billing-module-payment-intents/backend/repository/database";
import { Table as PaymentIntent } from "@sps/billing/models/payment-intent/backend/repository/database";
import { Table as IntentInvoice } from "@sps/billing/relations/payment-intents-to-invoices/backend/repository/database";
import { Table as Invoice } from "@sps/billing/models/invoice/backend/repository/database";
import { Table as SubjectOrder } from "@sps/rbac/relations/subjects-to-ecommerce-module-orders/backend/repository/database";
import { Table as SubjectTask } from "@sps/rbac/relations/subjects-to-crm-module-tasks/backend/repository/database";
import { Table as CrmTask } from "@sps/crm/models/task/backend/repository/database";
import { STORE_EMPLOYEE_TRAINING_KEY_PREFIX } from "@sps/crm/models/task/sdk/model";
import { Table as StoreFunnel } from "@sps/ecommerce/relations/stores-to-crm-module-funnels/backend/repository/database";
import { Table as FunnelTask } from "@sps/crm/relations/funnels-to-tasks/backend/repository/database";
import { Table as Profile } from "@sps/social/models/profile/backend/repository/database";
import { Table as SubjectProfile } from "@sps/rbac/relations/subjects-to-social-module-profiles/backend/repository/database";
import { Table as EcommerceOrder } from "@sps/ecommerce/models/order/backend/repository/database";
import { Table as EcommerceOffer } from "@sps/ecommerce/relations/stores-to-products/backend/repository/database";
import { Table as EcommerceOrderLine } from "@sps/ecommerce/relations/orders-to-products/backend/repository/database";
import { Table as OrderLineOffer } from "@sps/ecommerce/relations/orders-to-products-to-stores-to-products/backend/repository/database";
import { Table as EcommerceStoreOrder } from "@sps/ecommerce/relations/stores-to-orders/backend/repository/database";
import { Table as CrmTaskOffer } from "@sps/ecommerce/relations/stores-to-products-to-crm-module-tasks/backend/repository/database";
import { Table as CrmTaskOrder } from "@sps/ecommerce/relations/orders-to-crm-module-tasks/backend/repository/database";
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
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";

export class OrderQueries {
  constructor(private readonly db: PostgresJsDatabase<any>) {}

  private placedOrderInStore(storeId: string, productId?: string) {
    const storeOrder = this.db
      .select({ id: EcommerceStoreOrder.id })
      .from(EcommerceStoreOrder)
      .where(
        and(
          activeRecord(EcommerceStoreOrder),
          eq(EcommerceStoreOrder.storeId, storeId),
          eq(EcommerceStoreOrder.orderId, EcommerceOrder.id),
        ),
      );
    const storeWork = this.db
      .select({ id: CrmTaskOrder.taskId })
      .from(CrmTaskOrder)
      .innerJoin(
        CrmTaskOffer,
        and(
          activeRecord(CrmTaskOffer),
          eq(CrmTaskOffer.taskId, CrmTaskOrder.taskId),
        ),
      )
      .innerJoin(
        EcommerceOffer,
        and(
          activeRecord(EcommerceOffer),
          eq(EcommerceOffer.id, CrmTaskOffer.offerId),
        ),
      )
      .where(
        and(
          activeRecord(CrmTaskOrder),
          eq(EcommerceOffer.storeId, storeId),
          productId ? eq(EcommerceOffer.productId, productId) : undefined,
          eq(CrmTaskOrder.orderId, EcommerceOrder.id),
        ),
      );

    return and(
      exists(storeOrder),
      or(
        ne(EcommerceOrder.type, "cart"),
        ne(EcommerceOrder.status, "new"),
        exists(storeWork),
      ),
    );
  }

  private async trackStoreOrders(storeId: string) {
    const byStore = {
      and: [{ column: "storeId", method: "eq" as const, value: storeId }],
    };
    await trackRepositoryRead(EcommerceStoreOrder, this.db, byStore);
    await trackRepositoryRead(EcommerceOrder, this.db);
    await trackRepositoryRead(CrmTaskOrder, this.db);
    await trackRepositoryRead(CrmTaskOffer, this.db);
    await trackRepositoryRead(EcommerceOffer, this.db, byStore);
  }

  private async customerTasks(storeId: string) {
    await Promise.all([
      trackRepositoryRead(SubjectTask, this.db),
      trackRepositoryRead(CrmTask, this.db),
      trackRepositoryRead(FunnelTask, this.db),
      trackRepositoryRead(StoreFunnel, this.db, {
        and: [{ column: "storeId", method: "eq", value: storeId }],
      }),
    ]);
    return this.db
      .select({ subjectId: SubjectTask.subjectId, taskId: CrmTask.id })
      .from(SubjectTask)
      .innerJoin(
        CrmTask,
        and(activeRecord(CrmTask), eq(CrmTask.id, SubjectTask.crmModuleTaskId)),
      )
      .innerJoin(
        FunnelTask,
        and(activeRecord(FunnelTask), eq(FunnelTask.taskId, CrmTask.id)),
      )
      .innerJoin(
        StoreFunnel,
        and(
          activeRecord(StoreFunnel),
          eq(StoreFunnel.funnelId, FunnelTask.funnelId),
        ),
      )
      .where(
        and(
          activeRecord(SubjectTask),
          eq(SubjectTask.variant, "customer"),
          eq(FunnelTask.variant, "primary"),
          eq(StoreFunnel.storeId, storeId),
          notLike(CrmTask.openingKey, `${STORE_EMPLOYEE_TRAINING_KEY_PREFIX}%`),
        ),
      )
      .as("customer_tasks");
  }

  private async customerOrders(
    storeId: string,
    tasks: Awaited<ReturnType<OrderQueries["customerTasks"]>>,
  ) {
    await trackRepositoryRead(SubjectOrder, this.db);
    const owners = this.db
      .select({ subjectId: SubjectOrder.subjectId, orderId: EcommerceOrder.id })
      .from(SubjectOrder)
      .innerJoin(
        EcommerceOrder,
        and(
          activeRecord(EcommerceOrder),
          eq(EcommerceOrder.id, SubjectOrder.ecommerceModuleOrderId),
        ),
      )
      .where(and(activeRecord(SubjectOrder), this.placedOrderInStore(storeId)));
    const hasOwner = this.db
      .select({ id: SubjectOrder.id })
      .from(SubjectOrder)
      .where(
        and(
          activeRecord(SubjectOrder),
          eq(SubjectOrder.ecommerceModuleOrderId, EcommerceOrder.id),
        ),
      );
    const taskBuyers = this.db
      .select({ subjectId: tasks.subjectId, orderId: EcommerceOrder.id })
      .from(tasks)
      .innerJoin(
        CrmTaskOrder,
        and(activeRecord(CrmTaskOrder), eq(CrmTaskOrder.taskId, tasks.taskId)),
      )
      .innerJoin(
        EcommerceOrder,
        and(
          activeRecord(EcommerceOrder),
          eq(EcommerceOrder.id, CrmTaskOrder.orderId),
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
      trackRepositoryRead(Table, this.db),
      trackRepositoryRead(SubjectProfile, this.db),
      trackRepositoryRead(Profile, this.db),
    ]);
    const tasks = await this.customerTasks(storeId);
    const orders = await this.customerOrders(storeId, tasks);
    const ids = this.db
      .select({ id: tasks.subjectId })
      .from(tasks)
      .union(this.db.select({ id: orders.subjectId }).from(orders))
      .as("buyers");
    const profile = this.db
      .select({
        title: Profile.title,
        subtitle: Profile.subtitle,
        slug: Profile.slug,
      })
      .from(SubjectProfile)
      .innerJoin(
        Profile,
        and(
          activeRecord(Profile),
          eq(Profile.id, SubjectProfile.socialModuleProfileId),
        ),
      )
      .where(
        and(
          activeRecord(SubjectProfile),
          eq(SubjectProfile.subjectId, Table.id),
          inArray(SubjectProfile.variant, ["default", "telegram"]),
        ),
      )
      .orderBy(
        sql`case when ${SubjectProfile.variant} = 'default' then 0 else 1 end`,
        SubjectProfile.createdAt,
        SubjectProfile.id,
      )
      .limit(1)
      .as("buyer_profile");
    const matches = search
      ? or(
          sql`strpos(lower(${Table.slug}),lower(${search})) > 0`,
          sql`strpos(lower(${profile.slug}),lower(${search})) > 0`,
          sql`exists (select 1 from jsonb_each_text(${profile.title}) as t where strpos(lower(t.value),lower(${search})) > 0)`,
        )
      : undefined;
    const buyers = this.db
      .select({
        subjectId: Table.id,
        subjectSlug: sql<string>`${Table.slug}`.as("subject_slug"),
        profileSlug: profile.slug,
        title: profile.title,
        subtitle: profile.subtitle,
      })
      .from(ids)
      .innerJoin(Table, and(activeRecord(Table), eq(Table.id, ids.id)))
      .leftJoinLateral(profile, sql`true`)
      .where(and(customerId ? eq(Table.id, customerId) : undefined, matches))
      .as("store_buyers");
    const orderCounts = this.db
      .select({ subjectId: orders.subjectId, qty: count().as("qty") })
      .from(orders)
      .groupBy(orders.subjectId)
      .as("order_counts");
    const [items, [summary]] = await Promise.all([
      this.db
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
      this.db.select({ total: count() }).from(buyers),
    ]);
    return { items, total: summary.total };
  }

  async storeOrderCount(storeId: string) {
    await this.trackStoreOrders(storeId);
    const [row] = await this.db
      .select({ count: count() })
      .from(EcommerceOrder)
      .where(
        and(activeRecord(EcommerceOrder), this.placedOrderInStore(storeId)),
      );
    return row.count;
  }

  async storeOrder(storeId: string, orderId: string) {
    await this.trackStoreOrders(storeId);
    const [order] = await this.db
      .select({
        id: EcommerceOrder.id,
        status: EcommerceOrder.status,
        createdAt: EcommerceOrder.createdAt,
      })
      .from(EcommerceOrder)
      .where(
        and(
          activeRecord(EcommerceOrder),
          eq(EcommerceOrder.id, orderId),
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
        EcommerceOrder.id,
        this.db
          .select({ id: orders.orderId })
          .from(orders)
          .where(eq(orders.subjectId, customerId)),
      );
    }
    const visible = and(
      this.placedOrderInStore(storeId),
      customerScope,
      search
        ? sql`strpos(${EcommerceOrder.id}::text, lower(${search})) > 0`
        : undefined,
    );
    const [items, [row]] = await Promise.all([
      this.db
        .select({
          id: EcommerceOrder.id,
          type: EcommerceOrder.type,
          status: EcommerceOrder.status,
          createdAt: EcommerceOrder.createdAt,
        })
        .from(EcommerceOrder)
        .where(and(activeRecord(EcommerceOrder), visible))
        .orderBy(desc(EcommerceOrder.createdAt), desc(EcommerceOrder.id))
        .limit(limit)
        .offset(offset),
      this.db
        .select({ total: count() })
        .from(EcommerceOrder)
        .where(and(activeRecord(EcommerceOrder), visible)),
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
    await trackRepositoryRead(EcommerceStoreOrder, this.db);
    await trackRepositoryRead(EcommerceOrderLine, this.db, byProduct);
    await trackRepositoryRead(OrderLineOffer, this.db);
    await trackRepositoryRead(EcommerceOffer, this.db, byStore);
    await trackRepositoryRead(EcommerceOrder, this.db);
    await trackRepositoryRead(CrmTaskOrder, this.db);
    await trackRepositoryRead(CrmTaskOffer, this.db);

    const otherStoreOrder = this.db
      .select({ id: EcommerceStoreOrder.id })
      .from(EcommerceStoreOrder)
      .where(
        and(
          activeRecord(EcommerceStoreOrder),
          ne(EcommerceStoreOrder.storeId, storeId),
          eq(EcommerceStoreOrder.orderId, EcommerceOrder.id),
        ),
      );
    const selectedOffers = this.db
      .selectDistinct({
        lineId: OrderLineOffer.orderLineId,
        offerId: OrderLineOffer.offerId,
      })
      .from(OrderLineOffer)
      .where(
        and(
          activeRecord(OrderLineOffer),
          eq(OrderLineOffer.variant, "selected"),
        ),
      )
      .as("selected_offers");
    const orders = await this.db
      .select({
        id: EcommerceOrder.id,
        type: EcommerceOrder.type,
        status: EcommerceOrder.status,
        createdAt: EcommerceOrder.createdAt,
        quantity: sum(EcommerceOrderLine.quantity).mapWith(Number),
      })
      .from(EcommerceOrder)
      .innerJoin(
        EcommerceOrderLine,
        and(
          activeRecord(EcommerceOrderLine),
          eq(EcommerceOrderLine.orderId, EcommerceOrder.id),
        ),
      )
      .leftJoin(
        selectedOffers,
        eq(selectedOffers.lineId, EcommerceOrderLine.id),
      )
      .leftJoin(
        EcommerceOffer,
        and(
          activeRecord(EcommerceOffer),
          eq(EcommerceOffer.id, selectedOffers.offerId),
        ),
      )
      .where(
        and(
          activeRecord(EcommerceOrder),
          this.placedOrderInStore(storeId, productId),
          eq(EcommerceOrderLine.productId, productId),
          or(
            eq(EcommerceOffer.storeId, storeId),
            and(isNull(selectedOffers.offerId), notExists(otherStoreOrder)),
          ),
        ),
      )
      .groupBy(EcommerceOrder.id)
      .orderBy(desc(EcommerceOrder.createdAt), desc(EcommerceOrder.id))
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
      Action,
      EcommerceOrder,
      OrderIntent,
      PaymentIntent,
      IntentInvoice,
      Invoice,
    ]) {
      await trackRepositoryRead(table, this.db);
    }
    const unresolved = this.db
      .select({ id: OrderIntent.id })
      .from(OrderIntent)
      .innerJoin(
        PaymentIntent,
        eq(PaymentIntent.id, OrderIntent.billingModulePaymentIntentId),
      )
      .leftJoin(
        IntentInvoice,
        eq(IntentInvoice.paymentIntentId, PaymentIntent.id),
      )
      .leftJoin(Invoice, eq(Invoice.id, IntentInvoice.invoiceId))
      .where(
        and(
          eq(OrderIntent.orderId, EcommerceOrder.id),
          or(
            notInArray(PaymentIntent.status, [
              "succeeded",
              "failed",
              "canceled",
            ]),
            inArray(Invoice.status, ["open", "draft"]),
          ),
        ),
      );
    return this.db
      .select({
        id: Action.id,
        orderId: EcommerceOrder.id,
        status: EcommerceOrder.status,
      })
      .from(Action)
      .leftJoin(
        EcommerceOrder,
        sql`${EcommerceOrder.id}::text = ${Action.payload}->>'ecommerceModuleOrderId'`,
      )
      .where(
        and(
          eq(Action.variant, operationVariant),
          eq(sql`${Action.payload}->>'type'`, input.type),
          isNull(Action.expiresAt),
          input.id ? eq(Action.id, input.id) : undefined,
          or(
            isNull(EcommerceOrder.id),
            inArray(EcommerceOrder.status, input.settled),
            and(
              lte(Action.updatedAt, input.inactiveBefore),
              lte(EcommerceOrder.updatedAt, input.inactiveBefore),
            ),
          ),
          notExists(unresolved),
        ),
      )
      .orderBy(Action.updatedAt, Action.id)
      .limit(input.limit);
  }
}
