import { PrivateDirectory } from "@sps/providers-file-storage";
import {
  purgePrivateFileFixture,
  purgeFixture,
} from "../../../../../../../tools/testing/purge-fixture";
import { connectAgentProvider } from "../../../test-utils/agent-provider";
import { randomUUID } from "node:crypto";
import { Hono } from "hono";
import { Service as FileService } from "@sps/file-storage/models/file/backend/app/api/src/lib/service/singlepage";
import { Handler as SocialMessageHandler } from "@sps/rbac/models/subject/backend/app/api/src/lib/controller/startup/social-module/profile/find-by-id/chat/find-by-id/message/create";
import { Handler as Artifact } from "@sps/rbac/models/subject/backend/app/api/src/lib/controller/startup/ecommerce-module/order/id/work/artifact/read";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { eq, getTableName, inArray, sql as query } from "drizzle-orm";
import { withConsistencyDatabase } from "@sps/shared-backend-api";
import { createScenarioAssembly } from "../../../test-utils/assembly";
import { signJwt } from "@sps/backend-utils";
import {
  getDrizzle,
  getPostgresClient,
  resetPostgresClient,
} from "@sps/shared-backend-database-config";
import { createService as createSubject } from "@sps/rbac/models/subject/backend/app/api/src/lib/bootstrap";
import { KV_PROVIDER, OPEN_AI_STAGE_DECISION_MODEL } from "@sps/shared-utils";
import { createService as createWorker } from "@sps/rbac/models/execution/backend/app/api/src/lib/bootstrap";
import { api as rbacModuleSubjectApi } from "@sps/rbac/models/subject/sdk/server";
import {
  orderWorkPath,
  type IOrderWorkView,
} from "@sps/rbac/models/subject/sdk/model";
import { Table as SocialMessage } from "@sps/social/models/message/backend/repository/database";
import { Table as PublicFile } from "@sps/file-storage/models/file/backend/repository/database";
import { Table as PaymentIntent } from "@sps/billing/models/payment-intent/backend/repository/database";
import { Table as Invoice } from "@sps/billing/models/invoice/backend/repository/database";
import { Table as Transaction } from "@sps/billing/models/transaction/backend/repository/database";
import { Table as InvoiceTransaction } from "@sps/billing/relations/invoices-to-transactions/backend/repository/database";
import { type ISaveFunnel } from "@sps/crm/models/funnel/sdk/model";
import { Provider as KvProvider } from "@sps/providers-kv";
import { getApiUrl, getRequiredEnv } from "../../issue-154/test-utils/env";

import { workAccounts } from "../../../test-utils/work-accounts";

const cleanup: Array<() => Promise<unknown>> = [];
const by = (column: string, value: string) => ({
  params: { filters: { and: [{ column, method: "eq" as const, value }] } },
});
const operator = () => ({
  "X-RBAC-SECRET-KEY": getRequiredEnv("RBAC_SECRET_KEY"),
});
async function request(path: string, init?: RequestInit) {
  const url = getApiUrl() + path;
  const response = await fetch(url, init);
  if (response.status !== 503) {
    return response;
  }
  const refusal = await response.clone().text();
  if (!refusal.includes("Request admission unavailable")) {
    return response;
  }
  await new Promise((resolve) => setTimeout(resolve, 1100));
  return fetch(url, init);
}
const json = (headers: Record<string, string>, data: unknown) => ({
  method: "POST",
  headers: { ...headers, "Content-Type": "application/json" },
  body: JSON.stringify(data),
});

beforeEach(() => {
  jest
    .spyOn(FileService.prototype, "renderOrderReceipt")
    .mockResolvedValue(
      Buffer.from(
        "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=",
        "base64",
      ),
    );
});

afterEach(async () => {
  jest.restoreAllMocks();
  const failures: unknown[] = [];
  for (const remove of cleanup.splice(0).reverse()) {
    try {
      await remove();
    } catch (error) {
      failures.push(error);
    }
  }
  if (failures.length) {
    throw new AggregateError(failures, "Unable to remove order fixture data");
  }
});

afterAll(async () => {
  await getPostgresClient().end();
  resetPostgresClient();
  const provider = new KvProvider({ type: KV_PROVIDER }).client;
  if (provider.client && "disconnect" in provider.client) {
    provider.client.disconnect();
  }
});

async function physicalFixture() {
  const kind = "physical-order";
  const assembly = createScenarioAssembly();
  const subjects = createSubject(assembly);
  const { ecommerce, crm, billing } = subjects.modules;
  const db = getDrizzle({});
  const suffix = randomUUID();
  const actor = async (label: string) => {
    const who = await subjects.create({
      data: { slug: `issue418-${label}-${suffix}` },
    });
    const email = `issue418-${label}-${suffix}@example.test`;
    const identity = await subjects.module.identity.create({ data: { email } });
    await subjects.module.subjectsToIdentities.create({
      data: { subjectId: who.id, identityId: identity.id },
    });
    cleanup.push(async () => {
      const { role, subjectsToRoles } = subjects.module;
      const assignments = await subjectsToRoles.storedAssignments({
        subjectId: who.id,
      });
      for (const personal of await role.personalRoles(
        assignments.map((entry) => entry.roleId),
      )) {
        const owners = await subjectsToRoles.storedAssignments({
          roleId: personal.id,
        });
        if (
          owners.length &&
          owners.every((entry) => entry.subjectId === who.id)
        ) {
          await purgeFixture(role.repository, personal.id);
        }
      }
      await subjects.delete({ id: who.id });
      await subjects.module.identity.delete({ id: identity.id });
    });
    const token = await signJwt(
      { subjectId: who.id, type: "access", lifetimeInSeconds: 900 },
      getRequiredEnv("RBAC_JWT_SECRET"),
    );
    return { id: who.id, email, headers: { Authorization: `Bearer ${token}` } };
  };

  const [buyer, stranger, manager] = [
    await actor("buyer"),
    await actor("stranger"),
    await actor("manager"),
  ];
  const store = await ecommerce.store.create({
    data: { slug: `issue418-${suffix}`, title: { en: "Fixture store" } },
  });
  cleanup.push(async () => {
    await getPostgresClient().begin(async (sql) => {
      const funnels =
        await sql`select funnel_id from sps_ee_stores_to_crm_funnels where store_id=${store.id}`;
      const funnelIds = funnels.map((row) => row.funnel_id);
      const tasks =
        await sql`select task_id from sps_cm_funnels_to_tasks where funnel_id=any(${funnelIds}::uuid[])`;
      const taskIds = tasks.map((row) => row.task_id);
      const stages =
        await sql`delete from sps_cm_funnels_to_stages where funnel_id=any(${funnelIds}::uuid[]) returning stage_id`;
      await sql`delete from sps_rc_execution where id in (
        select execution.execution_id
        from sps_rc_execution_task_stage execution
        join sps_cm_tasks_to_stages stage
          on stage.id = execution.crm_task_stage_id
        where stage.task_id = any(${taskIds}::uuid[])
      )`;
      await sql`delete from sps_cm_tasks_to_stages where task_id=any(${taskIds}::uuid[])`;
      await sql`delete from sps_cm_tasks_to_offers where task_id=any(${taskIds}::uuid[])`;
      await sql`delete from sps_cm_tasks_to_orders where task_id=any(${taskIds}::uuid[])`;
      await sql`delete from sps_cm_funnels_to_offers where funnel_id=any(${funnelIds}::uuid[])`;
      await sql`delete from sps_cm_funnels_to_tasks where funnel_id=any(${funnelIds}::uuid[])`;
      await sql`delete from sps_cm_task where id=any(${taskIds}::uuid[])`;
      await sql`delete from sps_cm_stage where id=any(${stages.map((row) => row.stage_id)}::uuid[])`;
      await sql`delete from sps_ee_stores_to_crm_funnels where funnel_id=any(${funnelIds}::uuid[])`;
      await sql`delete from sps_cm_funnel where id=any(${funnelIds}::uuid[])`;
    });
    await ecommerce.store.delete({ id: store.id });
  });
  await subjects.module.subjectsToEcommerceModuleStores.create({
    data: {
      subjectId: manager.id,
      ecommerceModuleStoreId: store.id,
      variant: "owner",
    },
  });
  const currency = await billing.currency.create({
    data: {
      title: "Fixture RUB",
      slug: `issue418-${suffix}`,
      symbol: "₽",
      minorUnitDigits: 2,
    },
  });
  cleanup.push(() => billing.currency.delete({ id: currency.id }));
  const { product, offer } = await subjects.ecommerceCatalog.createOffer({
    subjectId: manager.id,
    data: {
      storeId: store.id,
      product: {
        title: { en: "Fixture SKU" },
        kind: "physical",
        formula: "unit_price * quantity",
      },
      prices: [{ currencyId: currency.id, amount: "25" }],
      settings: {},
    },
  });
  cleanup.push(() => ecommerce.product.delete({ id: product.id }));
  // Remove the SKU after the order and funnel have released their references.
  cleanup.unshift(() =>
    purgeFixture(ecommerce.storesToProducts.repository, offer.id),
  );
  cleanup.push(async () => {
    const paths = [
      `/api/ecommerce/products/${product.id}`,
      `/api/ecommerce/stores-to-products/${offer.id}`,
    ];
    const links = await ecommerce.storesToProductsToAttributes.find(
      by("storesToProductsId", offer.id),
    );
    for (const link of links) {
      paths.push(
        `/api/ecommerce/stores-to-products-to-attributes/${link.id}`,
        `/api/ecommerce/attributes/${link.attributeId}`,
      );
      const filter = by("attributeId", link.attributeId);
      for (const key of await ecommerce.attributeKeysToAttributes.find(
        filter,
      )) {
        paths.push(`/api/ecommerce/attribute-keys-to-attributes/${key.id}`);
      }
      for (const currencyLink of await ecommerce.attributesToBillingModuleCurrencies.find(
        filter,
      )) {
        paths.push(
          `/api/ecommerce/attributes-to-billing-module-currencies/${currencyLink.id}`,
        );
      }
    }
    await subjects.protectedContent.removeRecordPermissions(paths);
    await ecommerce.storesToProducts.delete({ id: offer.id });
  });
  const selection = await subjects.ecommerceModuleOrderCreate({
    subjectId: buyer.id,
    storeId: store.id,
    productId: product.id,
    offerId: offer.id,
    billingModuleCurrencyId: currency.id,
    quantity: 1,
  });
  const { orderId } = selection;
  cleanup.push(async () => {
    const saved = await ecommerce.order.work.findByOrder(orderId);
    const fileIds = [
      ...(saved?.files.flatMap((version) => [
        version.originalFileId,
        version.previewFileId,
      ]) ?? []),
      ...(saved?.receiptFileId ? [saved.receiptFileId] : []),
    ];
    const receipts = await ecommerce.ordersToFileStorageModuleFiles.find(
      by("orderId", orderId),
    );
    fileIds.push(
      ...receipts.flatMap((link) =>
        link.variant === "receipt-private"
          ? [link.fileStorageModuleFileId]
          : [],
      ),
    );
    const relation = ecommerce.order.ordersToBillingModulePaymentIntents;
    const intents = await relation.find(by("orderId", orderId));
    const invoiceIds = new Set<string>();
    for (const id of new Set(
      intents.map((link) => link.billingModulePaymentIntentId),
    )) {
      const invoiceLinks = await billing.paymentIntentsToInvoices.find(
        by("paymentIntentId", id),
      );
      for (const link of invoiceLinks) {
        invoiceIds.add(link.invoiceId);
      }
    }
    // Remove the fixture's evidence and payment selections before their file and line.
    await getPostgresClient().begin(async (sql) => {
      const effectKeys = [`receipt:${orderId}`, `notification:${orderId}`];
      await sql`delete from sps_bt_message as message
        using sps_bt_cs_to_ms_34z as link, sps_bt_channel as channel
        where message.id = link.me_id and link.cl_id = channel.id
          and channel.slug = 'ecommerce-order-payment-effects'
          and link.delivery_key = any(${effectKeys}::text[])`;
      await sql`delete from sps_ee_payment_order_line where order_line_id in
        (select id from sps_ee_os_to_ps_d4c where or_id = ${orderId})`;
      await sql`delete from sps_ee_order_line_offer where offer_id = ${offer.id}
        and order_line_id in (select id from sps_ee_os_to_ps_d4c where or_id = ${orderId})`;
    });
    await ecommerce.order.delete({ id: orderId });
    for (const id of new Set(
      intents.map((link) => link.billingModulePaymentIntentId),
    )) {
      await db.delete(PaymentIntent).where(eq(PaymentIntent.id, id));
    }
    if (invoiceIds.size) {
      const fixtureInvoices = Array.from(invoiceIds);
      await db.transaction(async (tx) => {
        const fixturePostings = tx
          .select({ id: InvoiceTransaction.transactionId })
          .from(InvoiceTransaction)
          .where(inArray(InvoiceTransaction.invoiceId, fixtureInvoices));
        // Keep the invoice links available until the postings and their currency links are removed.
        await tx
          .delete(Transaction)
          .where(inArray(Transaction.id, fixturePostings));
        await tx.delete(Invoice).where(inArray(Invoice.id, fixtureInvoices));
      });
    }
    for (const id of new Set(fileIds)) {
      await purgePrivateFileFixture(subjects.modules.fileStorage.file, { id });
    }
  });
  const checkoutPermission =
    await subjects.module.role.module.permission.findOrCreate({
      data: {
        type: "HTTP",
        method: "POST",
        path: `/api/rbac/subjects/${buyer.id}/ecommerce-module/orders/checkout`,
      },
    });
  cleanup.push(() =>
    purgeFixture(
      subjects.module.role.module.permission.repository,
      checkoutPermission.entity.id,
    ),
  );
  const initialStageId = "initial";
  const deliveryStages: ISaveFunnel["definition"]["stages"] = [
    {
      id: "delivery",
      name: "Awaiting assembly",
      actions: [
        {
          id: "prepare",
          name: "Begin assembly",
          actors: ["system"],
          evidence: ["delivery"],
          deliveryStage: "preparing",
          nextStageId: "shipping",
        },
      ],
    },
    {
      id: "shipping",
      name: "Assembling",
      actions: [
        {
          id: "ship",
          name: "Ship",
          actors: ["system"],
          evidence: ["delivery"],
          deliveryStage: "in-transit",
          nextStageId: "carrier",
        },
      ],
    },
    {
      id: "carrier",
      name: "With carrier",
      actions: [
        {
          id: "deliver",
          name: "Hand over",
          actors: ["system"],
          evidence: ["delivery"],
          deliveryStage: "delivered",
          outcome: "completed",
        },
      ],
    },
  ];
  const draft = await ecommerce.storesToCrmModuleFunnels.save({
    storeId: store.id,
    name: `Fixture ${kind}`,
    kind,
    definition: {
      initialStageId,
      stages: [
        {
          id: initialStageId,
          name: "Open",
          behavior: "external-event",
          actions: [
            {
              id: "payment",
              name: "Paid",
              actors: ["system"],
              evidence: ["external-event"],
              nextStageId: "delivery",
            },
          ],
        },
        ...deliveryStages,
      ],
    },
  });
  const task = await crm.task.open({
    storeId: store.id,
    funnelId: draft.id,
    customerId: buyer.id,
    actorId: buyer.id,
    operationKey: randomUUID(),
    orderId,
    offerId: offer.id,
    productId: product.id,
  });
  const scope = { storeId: store.id, taskId: task.id };
  cleanup.push(async () => {
    const social = subjects.modules.social;
    const channels = await social.threadsToCrmModuleTasks.channels({
      taskId: task.id,
    });
    await subjects.protectedContent.removeRecordPermissions([
      `/api/rbac/subjects/${buyer.id}/social-module/profiles`,
      ...channels.map(
        ({ chatId }) =>
          `/api/rbac/subjects/${buyer.id}/social-module/chats/${chatId}/threads`,
      ),
    ]);
    for (const { chatId, threadId } of channels) {
      const placements = await social.threadsToMessages.find(
        by("threadId", threadId),
      );
      for (const { messageId } of placements) {
        await db.delete(SocialMessage).where(eq(SocialMessage.id, messageId));
      }
      await social.thread.delete({ id: threadId });
      await social.chat.delete({ id: chatId });
    }
    for (const id of [buyer.id, manager.id]) {
      const profiles =
        await subjects.module.subjectsToSocialModuleProfiles.find(
          by("subjectId", id),
        );
      for (const { socialModuleProfileId } of profiles) {
        await social.profile.delete({ id: socialModuleProfileId });
      }
    }
  });
  await crm.task.assign({
    ...scope,
    assigneeId: manager.id,
    assigneeKind: "human",
    actorId: manager.id,
    expectedRevision: task.revision,
    operationKey: randomUUID(),
  });
  const work = ecommerce.order.work;
  await work.register({
    ...scope,
    orderId,
    customerId: buyer.id,
    kind,
  });
  const route = orderWorkPath(buyer.id, orderId);
  const getWork = async () => {
    const response = await request(route + "?" + new URLSearchParams(scope), {
      headers: buyer.headers,
    });
    expect(response.status).toBe(200);
    return ((await response.json()) as { data: IOrderWorkView }).data;
  };
  const checkoutInput = (ids: string[]) => ({
    email: buyer.email,
    provider: "dummy" as const,
    ecommerceModule: { orders: ids.map((id) => ({ id })) },
  });
  const checkout = (ids = [orderId]) =>
    rbacModuleSubjectApi.ecommerceModuleOrderCheckout({
      id: buyer.id,
      options: { headers: buyer.headers },
      data: checkoutInput(ids),
    });
  const webhook = (invoiceId: string) =>
    request(
      "/api/rbac/subjects/ecommerce-module/orders/payment-intents/dummy/webhook",
      json(operator(), { data: { id: invoiceId } }),
    );
  const check = () =>
    request(`/api/ecommerce/orders/${orderId}/check`, {
      method: "POST",
      headers: operator(),
    });
  return {
    assembly,
    subjects,
    crm,
    ecommerce,
    billing,
    product,
    offer,
    db,
    buyer,
    stranger,
    manager,
    scope,
    work,
    orderId,
    lineId: selection.lineId,
    task,
    currency,
    route,
    getWork,
    checkout,
    webhook,
    check,
  };
}

it("sends a draft, issues one invoice, and releases originals and corrections only to the paying buyer", async () => {
  const rollback = new Error("Discard the fixed result order fixture");
  const worker = createWorker(createScenarioAssembly());
  const subjects = worker.modules.rbac.subject;
  const credential = "offline-order-file-editor";
  const claim = "I have already paid.";
  const correction = "Please correct the contact details in the footer.";
  const approval = "The corrected document is approved.";
  const decisions: { paid: boolean; trigger: string; text?: string }[] = [];
  let handoverDuringPaymentCheck: (() => Promise<void>) | undefined;
  const provider = jest
    .spyOn(globalThis, "fetch")
    .mockImplementation(async (url, init) => {
      expect(new Headers(init?.headers).get("authorization")).toBe(
        `Bearer ${credential}`,
      );
      const request = JSON.parse(String(init?.body));
      if (String(url) === "https://api.openai.com/v1/decisions") {
        expect(request.model).toBe(OPEN_AI_STAGE_DECISION_MODEL);
        expect(request.questions).toHaveLength(1);
        const [question] = request.questions as {
          name: string;
          choices: { value: string }[];
        }[];
        expect(question.name).toBe("stage_progress");
        const offered = question.choices.map(({ value }) => value);
        const turns: { role: string; content: string }[] = request.input;
        const { currentStage, verifiedState } = JSON.parse(turns[0].content);
        const triggeredBy = turns
          .filter(({ role }) => role === "user")
          .map(({ content }) => JSON.parse(content))
          .find(
            ({ messageId }) => messageId === verifiedState.trigger.messageId,
          );
        const text = triggeredBy?.text;
        decisions.push({
          paid: verifiedState.paid,
          trigger: verifiedState.trigger.kind,
          text,
        });
        let choice = offered.includes("stay") ? "stay" : "stay_reply";
        if (
          verifiedState.trigger.kind === "payment" &&
          handoverDuringPaymentCheck
        ) {
          const takeOver = handoverDuringPaymentCheck;
          handoverDuringPaymentCheck = undefined;
          await takeOver();
        } else if (
          currentStage.requiresVerifiedPayment &&
          (verifiedState.paid || text === claim)
        ) {
          // Even a mistaken provider decision to advance cannot count as payment.
          choice = "advance_reply";
        } else if (text === correction) {
          choice = "stay_result";
        } else if (text === approval) {
          choice = "complete";
        }
        expect(offered).toContain(choice);
        return Response.json(
          {
            model: request.model,
            answers: [
              {
                type: "choice",
                name: question.name,
                choice,
                confidence: 1,
                probabilities: offered.map((value) => ({
                  value,
                  probability: value === choice ? 1 : 0,
                })),
              },
            ],
            usage: {
              input_tokens: 100,
              input_tokens_details: { cached_tokens: 0, cache_write_tokens: 0 },
              output_tokens: 0,
            },
          },
          { headers: { "x-request-id": randomUUID() } },
        );
      }
      expect(String(url)).toBe("https://api.openai.com/v1/chat/completions");
      expect(request.model).toBe("gpt-6.2-astra");
      const context = JSON.stringify(request.messages);
      let content: string;
      if (context.includes("PDF content as plain text")) {
        const updated = context.includes(correction);
        content = JSON.stringify({
          reply: updated
            ? "The corrected document is attached."
            : "The document is attached.",
          artifactText: updated
            ? "Client document. Footer: new telephone number."
            : "Client document. Footer: old telephone number.",
        });
      } else {
        content = "Please use the invoice in this chat.";
      }
      return Response.json({
        id: randomUUID(),
        choices: [{ message: { content } }],
        usage: { prompt_tokens: 100, completion_tokens: 25 },
      });
    });
  const { ecommerce, crm, billing } = subjects.modules;
  await getDrizzle({})
    .transaction((tx) =>
      withConsistencyDatabase(tx, async () => {
        jest
          .spyOn(subjects.customerWork, "wakePendingWork")
          .mockImplementation(() => {});
        const owner = await subjects.create({ data: {} });
        const buyer = await subjects.create({ data: {} });
        const stranger = await subjects.create({ data: {} });
        const store = await ecommerce.store.create({ data: {} });
        await subjects.module.subjectsToEcommerceModuleStores.create({
          data: {
            subjectId: owner.id,
            ecommerceModuleStoreId: store.id,
            variant: "owner",
          },
        });
        const { usd, open, storeWallet } = await workAccounts(
          subjects,
          store.id,
          owner.id,
        );
        await billing.walletsToCurrencies.applyDelta(storeWallet, usd.id, "10");
        const employee =
          await subjects.ecommerceModuleStoreFindByIdEmployeeCreate.execute(
            owner.id,
            {
              storeId: store.id,
              name: "File editor",
              operationKey: randomUUID(),
            },
          );
        if (employee.kind !== "create-employee")
          throw new Error("Expected an assigned employee");
        const assigneeId = employee.data.id;
        await connectAgentProvider(
          subjects,
          owner.id,
          store.id,
          assigneeId,
          credential,
        );
        await open(assigneeId);
        const { offer, product } = await subjects.ecommerceCatalog.createOffer({
          subjectId: owner.id,
          data: {
            storeId: store.id,
            product: {
              title: { en: "Document" },
              kind: "service",
              formula: "unit_price * quantity",
            },
            settings: { standalone: true, workPaymentMode: "fixed-result" },
            prices: [{ currencyId: usd.id, amount: "3" }],
          },
        });
        const funnel = await ecommerce.storesToCrmModuleFunnels.save({
          storeId: store.id,
          name: "Document",
          kind: "individual-service",
          definition: {
            initialStageId: "draft",
            stages: [
              {
                id: "draft",
                name: "Draft",
                instruction: "Prepare a draft and wait for payment.",
                output: "pdf",
                invoiceAfterResult: true,
                defaultAssigneeSubjectId: assigneeId,
                actions: [],
              },
              {
                id: "edit",
                name: "Edit",
                output: "pdf",
                instruction: "Apply the buyer's corrections.",
                evidenceInstruction: "The buyer approves the document.",
                defaultAssigneeSubjectId: assigneeId,
                actions: [],
              },
            ],
          },
        });
        await ecommerce.storesToProductsToCrmModuleFunnels.assign({
          storeId: store.id,
          productId: product.id,
          funnelId: funnel.id,
        });
        const discussion = await subjects.customerWork.execute(buyer.id, {
          operation: "add",
          storeId: store.id,
          productId: product.id,
          offerId: offer.id,
          operationKey: randomUUID(),
          selection: { billingModuleCurrencyId: usd.id },
        });
        const orderId = discussion.orderId!;
        const scope = { storeId: store.id, taskId: discussion.taskId };
        const social = subjects.modules.social;
        const [profile] =
          await subjects.module.subjectsToSocialModuleProfiles.find({
            params: {
              filters: {
                and: [
                  { column: "subjectId", method: "eq", value: buyer.id },
                  { column: "variant", method: "eq", value: "default" },
                ],
              },
            },
          });
        const messages = new Hono();
        messages.post(
          "/subjects/:id/profiles/:socialModuleProfileId/chats/:socialModuleChatId/threads/:socialModuleThreadId/messages",
          (c, next) => new SocialMessageHandler(subjects).execute(c, next),
        );
        const post = async (description: string) => {
          const body = new FormData();
          body.set(
            "data",
            JSON.stringify({ description, sourceSystemId: randomUUID() }),
          );
          const response = await messages.request(
            `/subjects/${buyer.id}/profiles/${profile.socialModuleProfileId}/chats/${discussion.chatId}/threads/${discussion.threadId}/messages`,
            { method: "POST", body },
          );
          if (!response.ok) throw new Error(await response.text());
          const {
            data: { id },
          } = (await response.json()) as { data: { id: string } };
          const request = await subjects.customerWork.pendingForMessage({
            threadId: discussion.threadId,
            messageId: id,
          });
          if (!request)
            throw new Error("The buyer message did not queue an Execution");
          const result = await worker.dispatch(request);
          expect(result.state).toBe("delivered");
          return id;
        };
        const nextRun = async () => {
          const [request] = await subjects.customerWork.listPendingWork({
            taskId: scope.taskId,
          });
          if (!request) throw new Error("The order has no pending Execution");
          const result = await worker.dispatch(request);
          expect(result.state).toBe("delivered");
          return { request, result };
        };
        const threadMessageIds = async () =>
          (
            await social.threadsToMessages.find(
              by("threadId", discussion.threadId),
            )
          )
            .map((placement) => placement.messageId)
            .sort();
        const fileMessage = async (fileId: string) => {
          const entries = await social.message.find({
            params: {
              filters: {
                and: [
                  {
                    column: "id",
                    method: "inArray",
                    value: await threadMessageIds(),
                  },
                ],
              },
            },
          });
          return entries.filter(
            (m) => m.metadata?.orderResultFileId === fileId,
          );
        };
        // Exercise artifact authorization with an authenticated subject supplied by the fixture.
        const read = (actor: string, id: string, method: "GET" | "HEAD") => {
          const app = new Hono<{ Variables: { signedInSubjectId: string } }>();
          const handler = new Artifact(subjects.orderWorkArtifact);
          app.on(["GET", "HEAD"], "/:orderId/artifacts/:artifactId", (c) => {
            c.set("signedInSubjectId", actor);
            return handler.execute(c);
          });
          return app.request("/" + orderId + "/artifacts/" + id, { method });
        };
        const work = ecommerce.order.work;
        const { request: opening, result: opened } = await nextRun();
        const order = await work.findByOrder(orderId);
        const draft = order!.files[0];
        expect(draft).toBeDefined();
        expect(await fileMessage(draft.previewFileId)).toHaveLength(1);
        const openingMessages = await threadMessageIds();
        expect(await worker.dispatch(opening)).toEqual(opened);
        expect(await threadMessageIds()).toEqual(openingMessages);
        await post(claim);
        expect(decisions).toContainEqual({
          paid: false,
          trigger: "customer-message",
          text: claim,
        });
        expect((await crm.task.get(scope)).stageId).toBe("draft");
        expect((await work.findByOrder(orderId))?.paid).toBeFalsy();
        const invoiceId = order!.resultInvoice!.id;
        const fileIds = [draft.originalFileId, draft.previewFileId];
        try {
          expect(await fileMessage(draft.originalFileId)).toHaveLength(0);
          const preview = await read(buyer.id, draft.previewFileId, "GET");
          expect(preview.status).toBe(200);
          expect((await preview.arrayBuffer()).byteLength).toBeGreaterThan(0);
          for (const method of ["GET", "HEAD"] as const) {
            expect(
              (await read(buyer.id, draft.originalFileId, method)).ok,
            ).toBe(false);
            expect(
              (await read(stranger.id, draft.previewFileId, method)).ok,
            ).toBe(false);
            expect(
              (await read(stranger.id, draft.originalFileId, method)).ok,
            ).toBe(false);
          }
          expect(
            await work.requestFixedResultPayment({
              ...scope,
              orderId,
              customerId: buyer.id,
              fileId: draft.id,
            }),
          ).toBe(invoiceId);
          const lines = await ecommerce.ordersToProducts.findSelection(
            by("orderId", orderId),
          );
          const issued = (await work.invoiceCheckout({
            orderId,
            customerId: buyer.id,
            lines,
          }))!;
          const [intent] = await tx
            .insert(PaymentIntent)
            .values({ amount: 3 })
            .returning();
          const billingPayment = ecommerce.order.paymentIntent;
          await billingPayment.prepareCheckoutDispatch({
            id: intent.id,
            provider: "dummy",
            currencyId: usd.id,
            metadata: {
              issuedInvoiceId: invoiceId,
              ecommerceModule: {
                orders: [{ id: orderId, orderWork: issued.checkout }],
              },
            },
          });
          const prepared = (await billingPayment.findById({ id: intent.id }))!;
          const invoice = await billingPayment.dummy({
            entity: prepared,
            action: "create",
          });
          expect(invoice.id).toBe(invoiceId);
          await ecommerce.order.ordersToBillingModulePaymentIntents.create({
            data: { orderId, billingModulePaymentIntentId: intent.id },
          });
          const payment = (await work.confirmPayment(orderId))!;
          const event = { orderId, eventId: payment.id };
          // A receipt outage must not keep the paid original behind the paywall.
          jest
            .mocked(FileService.prototype.renderOrderReceipt)
            .mockRejectedValueOnce(new Error("Receipt renderer unavailable"));
          await expect(
            subjects.orderWork.consumePayment(event),
          ).rejects.toThrow("Receipt renderer unavailable");
          expect(await fileMessage(draft.originalFileId)).toHaveLength(1);
          expect(
            (await read(buyer.id, draft.originalFileId, "GET")).status,
          ).toBe(200);
          expect(
            (await read(stranger.id, draft.originalFileId, "GET")).ok,
          ).toBe(false);
          const beforeReceipt = await threadMessageIds();
          const paid = await subjects.orderWork.consumePayment(event);
          expect(paid.receipt?.id).toBeTruthy();
          expect(await threadMessageIds()).toHaveLength(
            beforeReceipt.length + 1,
          );
          expect(paid.result?.id).toBe(draft.originalFileId);
          if (paid.receipt) fileIds.push(paid.receipt.id);
          const paidMessages = await threadMessageIds();
          expect(
            (await subjects.orderWork.consumePayment(event)).receipt?.id,
          ).toBe(paid.receipt?.id);
          expect(await threadMessageIds()).toEqual(paidMessages);
          const delivered = await fileMessage(draft.originalFileId);
          expect(delivered).toHaveLength(1);
          const placements =
            await subjects.modules.social.threadsToMessages.find(
              by("messageId", delivered[0].id),
            );
          expect(placements.map((link) => link.threadId)).toEqual([
            discussion.threadId,
          ]);
          for (const method of ["GET", "HEAD"] as const) {
            expect(
              (await read(buyer.id, draft.originalFileId, method)).status,
            ).toBe(200);
            expect(
              (await read(stranger.id, draft.originalFileId, method)).ok,
            ).toBe(false);
          }
          const original = Buffer.from(
            await (
              await read(buyer.id, draft.originalFileId, "GET")
            ).arrayBuffer(),
          );
          expect(original.toString("ascii", 0, 4)).toBe("%PDF");
          const assign = async (target: string) =>
            subjects.ecommerceModuleStoreFindByIdCrmModuleTaskFindByIdAssigneeUpdate.execute(
              owner.id,
              {
                ...scope,
                expectedRevision: (await crm.task.get(scope)).revision,
                assigneeId: target,
                operationKey: randomUUID(),
              },
            );
          const [noticeWork] = await subjects.customerWork.listPendingWork({
            taskId: scope.taskId,
          });
          expect(
            await crm.tasksToStages.findByIdEvent({ id: noticeWork.eventId }),
          ).toMatchObject({
            kind: "customer-work-resumed",
            actorKind: "system",
            detail: {
              evidence: { kind: "external-event", referenceId: payment.id },
            },
          });
          let messagesAfterHandover: string[] | undefined;
          handoverDuringPaymentCheck = async () => {
            await assign(owner.id);
            messagesAfterHandover = await threadMessageIds();
          };
          const noticeDecision = await worker.dispatch(noticeWork);
          expect(noticeDecision.state).toBe("delivered");
          expect(handoverDuringPaymentCheck).toBeUndefined();
          expect(await worker.findExecution(noticeDecision.id)).toMatchObject({
            eventId: noticeWork.eventId,
            stepKey: "stage-check",
            result: {
              decisionAnswer: { name: "stage_progress", choice: "stay" },
            },
          });
          expect(await threadMessageIds()).toEqual(messagesAfterHandover);
          expect(await crm.task.get(scope)).toMatchObject({
            stageId: "draft",
            assigneeId: owner.id,
          });
          expect(
            await crm.tasksToStages.findByIdEvent({ id: noticeWork.eventId }),
          ).toMatchObject({ pending: false });
          const calls = jest.mocked(fetch).mock.calls.length;
          const otherWorker = createWorker(createScenarioAssembly());
          await expect(otherWorker.dispatch(noticeWork)).resolves.toEqual(
            noticeDecision,
          );
          for (const otherScope of [
            { assigneeId: owner.id },
            { storeId: randomUUID() },
            { taskId: randomUUID() },
            { assignmentRevision: noticeWork.assignmentRevision + 1 },
          ]) {
            await expect(
              otherWorker.dispatch({ ...noticeWork, ...otherScope }),
            ).rejects.toThrow(/^(Conflict|Forbidden|Not Found) error\./);
          }
          const recordedChecks = (await worker.findForTask(scope)).filter(
            ({ eventId }) => eventId === noticeWork.eventId,
          );
          expect(recordedChecks.map(({ id }) => id)).toEqual([
            noticeDecision.id,
          ]);
          const messagesBeforeReplay = await threadMessageIds();
          await subjects.orderWork.consumePayment(event);
          expect(await threadMessageIds()).toEqual(messagesBeforeReplay);
          expect(
            await subjects.customerWork.listPendingWork({
              taskId: scope.taskId,
            }),
          ).toEqual([]);
          await assign(assigneeId);
          const returned = await crm.task.get(scope);
          const pendingAfterHandback =
            await subjects.customerWork.listPendingWork({
              taskId: scope.taskId,
            });
          expect(pendingAfterHandback).toHaveLength(1);
          const [handback] = pendingAfterHandback;
          expect(handback).toMatchObject({
            assigneeId,
            assignmentRevision: returned.assignmentRevision,
          });
          expect(
            await crm.tasksToStages.findByIdEvent({ id: handback.eventId }),
          ).toMatchObject({
            kind: "customer-work-resumed",
            actorKind: "system",
            causeId: null,
            operationKey: `resume-work:${returned.assignmentRevision}`,
          });
          expect(jest.mocked(fetch).mock.calls).toHaveLength(calls);
          await post("Please continue after my confirmed payment.");
          const processed = new Set<string>();
          while ((await crm.task.get(scope)).stageId !== "edit") {
            const pending = await subjects.customerWork.listPendingWork({
              taskId: scope.taskId,
            });
            const request = pending.find(
              (item) => !processed.has(item.eventId),
            );
            if (!request)
              throw new Error("Payment did not queue the editing stage");
            processed.add(request.eventId);
            const result = await worker.dispatch(request);
            expect(result.state).toBe("delivered");
          }
          expect(await crm.task.get(scope)).toMatchObject({ stageId: "edit" });
          expect(decisions).toContainEqual(
            expect.objectContaining({ paid: true, trigger: "payment" }),
          );
          const correctionId = await post(correction);
          expect((await crm.task.get(scope)).stageId).toBe("edit");
          expect((await crm.task.get(scope)).status).not.toBe("closed");
          const edited = await work.findByOrder(orderId);
          const updated = edited!.files.at(-1)!;
          expect(updated.originalFileId).not.toBe(draft.originalFileId);
          expect(await fileMessage(updated.originalFileId)).toHaveLength(1);
          for (const method of ["GET", "HEAD"] as const) {
            expect(
              (await read(buyer.id, updated.originalFileId, method)).status,
            ).toBe(200);
            expect(
              (await read(stranger.id, updated.originalFileId, method)).ok,
            ).toBe(false);
          }
          const current = Buffer.from(
            await (
              await read(buyer.id, updated.originalFileId, "GET")
            ).arrayBuffer(),
          );
          const first = Buffer.from(
            await (
              await read(buyer.id, draft.originalFileId, "GET")
            ).arrayBuffer(),
          );
          expect(current.toString("ascii", 0, 4)).toBe("%PDF");
          expect(first).toEqual(original);
          expect(current).not.toEqual(original);
          const approvalId = await post(approval);
          const timeline = await social.threadsToMessages.find(
            by("threadId", discussion.threadId),
          );
          const correctionPlacement = timeline.find(
            (link) => link.messageId === correctionId,
          )!;
          const approvalPlacement = timeline.find(
            (link) => link.messageId === approvalId,
          )!;
          expect(correctionPlacement.createdAt).toEqual(
            approvalPlacement.createdAt,
          );
          const through = async (placementId: string) =>
            (
              await social.threadsToMessages.recentThrough(
                discussion.threadId,
                placementId,
                100,
              )
            ).map((link) => link.messageId);
          const correctedMessage = (
            await fileMessage(updated.originalFileId)
          )[0].id;
          expect(await through(correctionPlacement.id)).toContain(correctionId);
          expect(await through(correctionPlacement.id)).not.toContain(
            correctedMessage,
          );
          expect(await through(approvalPlacement.id)).toEqual(
            expect.arrayContaining([
              correctionId,
              correctedMessage,
              approvalId,
            ]),
          );
          expect(decisions).toContainEqual({
            paid: true,
            trigger: "customer-message",
            text: approval,
          });
          expect((await crm.task.get(scope)).status).toBe("closed");
          const final = await work.findByOrder(orderId);
          expect(final?.resultInvoice?.id).toBe(invoiceId);
          expect(final?.paid?.id).toBe(payment.id);
        } finally {
          const recorded = await work.findByOrder(orderId);
          for (const file of recorded?.files ?? [])
            fileIds.push(file.originalFileId, file.previewFileId);
          for (const id of new Set(fileIds))
            await purgePrivateFileFixture(subjects.modules.fileStorage.file, {
              id,
            });
        }
        throw rollback;
      }),
    )
    .catch(async (error) => {
      await Promise.all(provider.mock.results.map(({ value }) => value));
      if (error !== rollback) throw error;
    });
}, 300_000);

it("records the physical status in order and CRM and deduplicates handing it over", async () => {
  const f = await physicalFixture();
  expect(await f.crm.tasksToStages.stageStates(f.task.id)).toMatchObject({
    initial: "current",
    delivery: "pending",
  });
  const [invoice] = (await f.checkout()).billingModule.invoices;
  expect((await f.webhook(invoice.id)).status).toBe(200);
  expect((await f.check()).ok).toBe(true);
  const paid = await f.work.confirmPayment(f.orderId);
  if (!paid) throw new Error("Missing physical order payment");
  await f.subjects.orderWork.consumePayment({
    orderId: f.orderId,
    eventId: paid.id,
  });
  expect(await f.crm.tasksToStages.stageStates(f.task.id)).toMatchObject({
    initial: "completed",
    delivery: "current",
  });
  const fulfill = (actor: string) =>
    `/api/rbac/subjects/${actor}/ecommerce-module/stores/${f.scope.storeId}/orders/${f.orderId}/crm-module/tasks/${f.scope.taskId}/fulfillment`;
  const managerRoute = fulfill(f.manager.id);
  const workerRoute = fulfill(f.stranger.id);
  const prepare = {
    stage: "preparing",
    operationKey: randomUUID(),
  };
  const denied = await request(
    fulfill(f.buyer.id),
    json(f.buyer.headers, { data: prepare }),
  );
  expect(denied.ok).toBe(false);
  const preparation = await request(
    managerRoute,
    json(f.manager.headers, { data: prepare }),
  );
  if (!preparation.ok) {
    throw new Error(
      `Preparing physical order returned ${preparation.status}: ${await preparation.text()}`,
    );
  }
  const prepared = await f.crm.task.get(f.scope);
  expect(prepared.stageId).toBe("shipping");
  expect(
    (await request(managerRoute, json(f.manager.headers, { data: prepare })))
      .status,
  ).toBe(200);
  expect((await f.crm.task.get(f.scope)).revision).toBe(prepared.revision);
  expect((await f.ecommerce.order.findById({ id: f.orderId }))?.status).toBe(
    "packaging",
  );
  const packing = await f.crm.task.get(f.scope);
  expect(packing.stageId).toBe("shipping");
  await f.subjects.module.subjectsToEcommerceModuleStores.create({
    data: {
      subjectId: f.stranger.id,
      ecommerceModuleStoreId: f.scope.storeId,
      variant: "crm-worker",
    },
  });
  await f.crm.task.assign({
    ...f.scope,
    actorId: f.manager.id,
    expectedRevision: packing.revision,
    assigneeId: f.stranger.id,
    assigneeKind: "human",
    operationKey: randomUUID(),
  });
  const ship = {
    stage: "in-transit",
    trackingNumber: "TEST-418",
    operationKey: randomUUID(),
  };
  expect(
    (await request(managerRoute, json(f.manager.headers, { data: ship })))
      .status,
  ).toBe(403);
  expect(
    (await request(workerRoute, json(f.stranger.headers, { data: ship })))
      .status,
  ).toBe(200);
  expect((await f.crm.task.get(f.scope)).stageId).toBe("carrier");
  expect((await f.getWork()).trackingNumber).toBe("TEST-418");
  const handoff = {
    stage: "delivered",
    carrierEvidenceId: "TEST-HANDOFF-418",
    operationKey: randomUUID(),
  };
  const delivered = await request(
    workerRoute,
    json(f.stranger.headers, { data: handoff }),
  );
  const duplicate = await request(
    workerRoute,
    json(f.stranger.headers, { data: handoff }),
  );
  expect([delivered.status, duplicate.status]).toEqual([200, 200]);
  expect(await delivered.json()).toEqual(await duplicate.json());
  expect((await f.getWork()).state).toBe("delivered");
  expect((await f.ecommerce.order.findById({ id: f.orderId }))?.status).toBe(
    "completed",
  );
  expect((await f.work.findByOrder(f.orderId))?.fulfillment).toHaveLength(3);
  expect((await f.crm.task.get(f.scope)).status).toBe("closed");
});

it("withdraws an existing public receipt and publishes the verified copy only for its buyer", async () => {
  const { mkdir, mkdtemp, readFile, rm, unlink, writeFile } =
    await import("node:fs/promises");
  const f = await physicalFixture();
  const order = await f.ecommerce.order.create({
    data: { type: "history", status: "paid" },
  });
  const { file } = f.subjects.modules.fileStorage;
  await f.subjects.module.subjectsToEcommerceModuleOrders.create({
    data: { subjectId: f.buyer.id, ecommerceModuleOrderId: order.id },
  });
  const folder = "file-storage/static";
  const name = `issue418-receipt-${randomUUID()}.png`;
  const pathname = `apps/api/public/${folder}/${name}`;
  const publicPath = `/public/${folder}/${name}`;
  const bytes = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=",
    "base64",
  );
  await mkdir(`apps/api/public/${folder}`, { recursive: true });
  await writeFile(pathname, bytes);
  const alias = await file.create({
    data: {
      file: `/public/${folder}/${name}`,
      adminTitle: "Ordinary metadata for the same object",
      mimeType: "image/png",
      extension: "png",
      size: bytes.length,
    },
  });
  cleanup.push(() =>
    f.db.delete(PublicFile).where(eq(PublicFile.id, alias.id)),
  );
  const source = await file.create({
    data: {
      file: `/${folder}/${name}`,
      adminTitle: "Public receipt migration fixture",
      mimeType: "image/png",
      extension: "png",
      size: bytes.length,
    },
  });
  await f.ecommerce.ordersToFileStorageModuleFiles.create({
    data: {
      orderId: order.id,
      fileStorageModuleFileId: source.id,
      variant: "receipt-default",
    },
  });
  cleanup.push(async () => {
    const copy = await file.privateContent.findByLegacyOrigin(source.id);
    await f.ecommerce.order.delete({ id: order.id });
    await f.db.delete(PublicFile).where(eq(PublicFile.id, source.id));
    if (copy) {
      // Receipt protection deliberately blocks ordinary file deletion.
      await purgeFixture(file.repository, copy.id);
      await new PrivateDirectory().remove(copy.id);
    }
    await unlink(pathname).catch(() => undefined);
  });
  for (const method of ["GET", "HEAD"]) {
    expect((await request(publicPath, { method })).status).toBe(404);
    for (const { id } of [source, alias]) {
      expect(
        (
          await request(`/api/file-storage/files/${id}/content`, {
            method,
            headers: operator(),
          })
        ).status,
      ).toBe(404);
      expect(
        (
          await request(`/api/file-storage/files/${id}`, {
            method,
            headers: operator(),
          })
        ).status,
      ).toBe(404);
    }
  }
  const dump = file.repository.configuration.repository.dump;
  const seedDirectory = dump.directory;
  const temporaryDirectory = await mkdtemp(join(tmpdir(), "sps-order-dump-"));
  try {
    dump.directory = temporaryDirectory;
    // Export only this fixture. Receipt metadata belongs in the JSON even
    // though neither alias may be downloaded through the public API.
    await f.db.transaction(async (tx) =>
      withConsistencyDatabase(tx, async () => {
        const table = query.identifier(getTableName(PublicFile));
        await tx.execute(
          query`CREATE TEMP TABLE ${table} ON COMMIT DROP AS SELECT * FROM public.${table} WHERE id IN (${source.id},${alias.id})`,
        );
        await file.dump();
        for (const row of [source, alias]) {
          const record = JSON.parse(
            await readFile(join(temporaryDirectory, row.id + ".json"), "utf8"),
          );
          expect(record).toMatchObject({
            id: row.id,
            file: row.file,
            deletedAt: null,
          });
        }
      }),
    );
  } finally {
    dump.directory = seedDirectory;
    await rm(temporaryDirectory, { recursive: true, force: true });
  }
  const migration = f.subjects.orderWork.legacyReceipts;
  const dryRun = await migration.migrate(source.id, false);
  expect(dryRun).toMatchObject({ status: "ready", size: bytes.length });
  await expect(readFile(pathname)).resolves.toEqual(bytes);
  const published = await migration.migrate(source.id, true);
  expect(published).toMatchObject({
    status: "migrated",
    digest: dryRun.digest,
    size: bytes.length,
  });
  await expect(readFile(pathname)).rejects.toMatchObject({ code: "ENOENT" });
  await expect(migration.migrate(source.id, true)).resolves.toEqual(published);
  const [historyOrder] = await rbacModuleSubjectApi.ecommerceModuleOrderList({
    id: f.buyer.id,
    host: getApiUrl(),
    options: { headers: f.buyer.headers },
    params: { ...by("id", order.id).params, includeCustomerDetails: true },
  });
  const receipts = historyOrder?.customerDetails?.checkout?.receipts;
  expect(receipts).toEqual([
    { id: published.privateFileId, path: expect.any(String) },
  ]);
  const [receipt] = receipts!;
  const protectedResult = await request(receipt.path, {
    headers: f.buyer.headers,
  });
  expect(protectedResult.status).toBe(200);
  expect(Buffer.from(await protectedResult.arrayBuffer())).toEqual(bytes);
  const denied = await request(
    receipt.path.replace(f.buyer.id, f.stranger.id),
    { headers: f.stranger.headers },
  );
  expect(denied.ok).toBe(false);
  expect((await request(publicPath)).status).toBe(404);

  const orphanName = `issue418-orphan-${randomUUID()}.png`;
  const orphanPath = `apps/api/public/${folder}/${orphanName}`;
  await writeFile(orphanPath, bytes);
  const orphan = await file.create({
    data: {
      file: `/${folder}/${orphanName}`,
      adminTitle: `Ecommerce Module | Order ${randomUUID()} | Receipt`,
      mimeType: "image/png",
      extension: "png",
      size: bytes.length,
    },
  });
  const held = await migration.migrate(orphan.id, true);
  cleanup.push(async () => {
    await f.db.delete(PublicFile).where(eq(PublicFile.id, orphan.id));
    await purgePrivateFileFixture(file, { id: held.privateFileId! });
    await unlink(orphanPath).catch(() => undefined);
  });
  expect(held).toMatchObject({ status: "quarantined", digest: dryRun.digest });
  await expect(readFile(orphanPath)).rejects.toMatchObject({ code: "ENOENT" });
  await expect(migration.migrate(orphan.id, true)).resolves.toEqual(held);
  const orphanArtifact =
    orderWorkPath(f.buyer.id, order.id) + `/artifacts/${held.privateFileId}`;
  expect((await request(orphanArtifact, { headers: f.buyer.headers })).ok).toBe(
    false,
  );
});
