import { v5 as uuidV5 } from "uuid";
import { consistencyContext } from "@sps/shared-backend-api";
import {
  canDiscussCompletedOrder,
  readStorefrontDialogButtons,
  readStorefrontOrderButtons,
  type IStorefrontCatalog,
  type IStorefrontConversation,
  type IStorefrontConversations,
  type IStorefrontResult,
  type IStorefrontProduct,
  type ICustomerWorkOfferAvailability,
  type TStorefrontTitle,
  type TStorefrontDialogTurn,
  type TStorefrontCommand,
} from "@sps/rbac/models/subject/sdk/model";
import type { Service as SubjectService } from "../../index";
import {
  Service as StorefrontDialog,
  type IStorefrontDialogContext,
} from "./storefront-dialog";
import {
  catalogFixedPriceLabel,
  catalogUsagePriceLabel,
  criteria,
  inIds,
  isStorefrontConsultation,
} from "./utils";

interface IChannelOptions {
  senderAccessToken?: string;
  channel: string;
  storeId?: string;
  storeSlug?: string;
  files?: File[];
}

interface IDialogOptions {
  senderAccessToken?: string;
  onReply?: IStorefrontDialogContext["onReply"];
  quietReopen?: boolean;
  scope: string;
  sourceTaskId?: string;
  storeId?: string;
  storeSlug?: string;
  files?: File[];
  sourceSystemId?: string;
  replyToMessageId?: string;
  onSelect?: (conversation: IStorefrontConversation) => Promise<void>;
  verifyThread?: (conversation: IStorefrontConversation) => Promise<void>;
}

export class Service {
  constructor(private readonly subject: SubjectService) {}

  private store(options: { storeId?: string; storeSlug?: string }) {
    return this.subject.modules.ecommerce.store.storefront(
      options.storeId ?? options.storeSlug,
      options.storeId ? "id" : "slug",
    );
  }

  private async products(
    storeId: string,
    productId?: string,
    includePricing = false,
  ): Promise<IStorefrontProduct[]> {
    const { ecommerce } = this.subject.modules;
    const selections = await ecommerce.store.retailProducts(storeId, productId);
    if (!selections.length) return [];
    const productIds = selections.map(({ product }) => product.id);
    const [links, funnel] = await Promise.all([
      ecommerce.categoriesToProducts.find(
        inIds("productId", productIds, { variant: "default" }),
      ),
      this.subject.customerWork.storefrontConsultationFunnel(storeId),
    ]);
    const categoriesByProduct = new Map<string, Set<string>>();
    for (const { productId, categoryId } of links) {
      const ids = categoriesByProduct.get(productId) ?? new Set<string>();
      ids.add(categoryId);
      categoriesByProduct.set(productId, ids);
    }
    return Promise.all(
      selections.map(async ({ product, offer }) => {
        const work = await this.subject.customerWork.availability(
          { storeId, productId: product.id, offerId: offer.id },
          { includeTariff: includePricing },
        );
        const pricingLabel = includePricing
          ? await this.pricingLabel(
              offer.id,
              Boolean(offer.settings?.workTokenPricing),
              work,
            )
          : undefined;
        return {
          productId: product.id,
          offerId: offer.id,
          kind: product.kind,
          slug: product.slug,
          title: product.title ?? { en: product.adminTitle },
          description: product.shortDescription ?? undefined,
          pricingLabel,
          categoryIds: [...(categoriesByProduct.get(product.id) ?? [])],
          consultation: Boolean(funnel),
          order: work.order,
        };
      }),
    );
  }

  private async pricingLabel(
    offerId: string,
    metered: boolean,
    work: ICustomerWorkOfferAvailability,
  ): Promise<TStorefrontTitle | undefined> {
    if (metered) {
      return catalogUsagePriceLabel(work.workTokenTariff);
    }
    try {
      const quotes =
        await this.subject.modules.ecommerce.storesToProducts.quoteCurrencies({
          offerId,
          quantity: 1,
          currencyId: "",
        });
      return catalogFixedPriceLabel(quotes);
    } catch (error) {
      if (
        error instanceof Error &&
        /^(Configuration|Not Found|Validation) error\./i.test(error.message)
      ) {
        return;
      }
      throw error;
    }
  }

  async catalogForStore(storeId: string): Promise<IStorefrontCatalog> {
    const [products, funnel] = await Promise.all([
      this.products(storeId, undefined, true),
      this.subject.customerWork.storefrontConsultationFunnel(storeId),
    ]);
    const ids = [
      ...new Set(products.flatMap(({ categoryIds }) => categoryIds)),
    ];
    const categories = ids.length
      ? await this.subject.modules.ecommerce.category.find(
          inIds("id", ids, { variant: "default" }),
        )
      : [];
    const categoryIds = new Set(categories.map(({ id }) => id));
    return {
      storeId,
      consultation: Boolean(funnel),
      categories: categories.map(({ id, slug, title, adminTitle }) => ({
        id,
        slug,
        title: title ?? { en: adminTitle },
      })),
      products: products.map((product) => ({
        ...product,
        categoryIds: product.categoryIds.filter((id) => categoryIds.has(id)),
      })),
    };
  }

  private async assertBuyer(customerId: string) {
    const customer = await this.subject.findById({ id: customerId });
    if (
      !customer ||
      customer.variant === "anonymous" ||
      customer.variant === "agent"
    ) {
      throw new Error("Forbidden error. A buyer session is required");
    }
  }

  private async selectedForStore(
    customerId: string,
    storeId: string,
    channel: string,
  ) {
    const taskId = await this.subject.repository.storefrontSelection(
      customerId,
      storeId,
      channel,
    );
    if (!taskId) {
      return;
    }
    const task = await this.subject.modules.crm.task.findById({ id: taskId });
    if (!task || task.customerId !== customerId || task.storeId !== storeId) {
      return;
    }
    return this.subject.customerWork.storefrontConversation(task);
  }

  private async dialogTarget(
    customerId: string,
    storeId: string,
    taskId: string,
  ) {
    const task = await this.subject.modules.crm.task.get({ storeId, taskId });
    if (task.customerId !== customerId || task.storeId !== storeId) {
      throw new Error("Not Found error. Conversation unavailable");
    }
    const conversation =
      await this.subject.customerWork.storefrontConversation(task);
    if (!conversation) {
      throw new Error("Not Found error. Conversation unavailable");
    }
    if (task.orderId) {
      await this.subject.ecommerceModuleOrderAssertAccess({
        subjectId: customerId,
        orderId: task.orderId,
      });
    }
    if (canDiscussCompletedOrder(task)) {
      const threadId =
        await this.subject.customerWork.orderSupport.ensure(task);
      if (threadId) {
        return { ...conversation, threadId, threadVariant: "support" as const };
      }
    }
    return conversation;
  }

  async dialog(
    customerId: string,
    turn: TStorefrontDialogTurn,
    options: IDialogOptions,
  ) {
    await this.assertBuyer(customerId);
    const afterCommit: Array<() => Promise<void>> = [];
    const result = await this.subject.repository.withSubjectLock(
      { subjectId: customerId },
      async () => {
        const { id: storeId } = await this.store(options);
        const target = (taskId: string) =>
          this.dialogTarget(customerId, storeId, taskId);
        const select = async (conversation: IStorefrontConversation) => {
          await this.subject.repository.selectStorefrontConversation(
            customerId,
            storeId,
            options.scope,
            conversation.taskId,
          );
          await options.onSelect?.(conversation);
        };
        const current = async () => {
          if (options.sourceTaskId) {
            return target(options.sourceTaskId);
          }
          const selected = await this.selectedForStore(
            customerId,
            storeId,
            options.scope,
          );
          if (!selected) {
            return undefined;
          }
          return target(selected.taskId);
        };
        return new StorefrontDialog(this.subject).turn(customerId, turn, {
          storeId,
          files: options.files ?? [],
          quietReopen: options.quietReopen,
          onReply: options.onReply,
          senderAccessToken: options.senderAccessToken,
          sourceSystemId: options.sourceSystemId,
          replyToMessageId: options.replyToMessageId,
          select,
          current,
          afterCommit: (work) => {
            const effects =
              consistencyContext.getStore()?.commitEffects ?? afterCommit;
            effects.push(work);
          },
          verifyThread: options.verifyThread,
          orders: async () =>
            (await this.conversationsForStore(customerId, storeId)).filter(
              (item) => Boolean(item.orderId),
            ),
          resume: target,
          openConsultation: async () => {
            const view = await this.open(customerId, storeId, {
              operation: "open-consultation",
              operationKey: turn.operationKey,
            });
            return target(view.taskId);
          },
          order: async (
            productId: string,
            sourceTaskId: string,
            messageId: string,
          ) => {
            const view = await this.orderRecommendation(
              customerId,
              storeId,
              { operation: "order-recommendation", productId, messageId },
              sourceTaskId,
            );
            return target(view.taskId);
          },
        });
      },
    );
    for (const work of afterCommit) {
      await work();
    }
    return result;
  }

  async selected(customerId: string, options: IChannelOptions) {
    await this.assertBuyer(customerId);
    const store = await this.store(options);
    return this.selectedForStore(customerId, store.id, options.channel);
  }

  async conversations(
    customerId: string,
    options: IChannelOptions,
  ): Promise<IStorefrontConversations> {
    await this.assertBuyer(customerId);
    const store = await this.store(options);
    const [selected, items] = await Promise.all([
      this.selectedForStore(customerId, store.id, options.channel),
      this.conversationsForStore(customerId, store.id),
    ]);
    if (selected && !items.some(({ taskId }) => taskId === selected.taskId)) {
      items.unshift(selected);
    }
    return { items, selectedTaskId: selected?.taskId };
  }

  private async conversationsForStore(customerId: string, storeId: string) {
    const items = new Map<string, IStorefrontConversation>();
    let cursor: string | undefined;
    do {
      const page = await this.subject.modules.crm.task.list({
        storeId,
        customerId,
        limit: 50,
        cursor,
      });
      const conversations = await Promise.all(
        page.items.map((task) =>
          this.subject.customerWork.storefrontConversation(task),
        ),
      );
      for (const item of conversations) {
        if (item) {
          items.set(item.taskId, item);
        }
      }
      cursor = page.nextCursor ?? undefined;
    } while (cursor);
    return [...items.values()];
  }

  async execute(
    customerId: string,
    command: TStorefrontCommand,
    options: IChannelOptions,
  ): Promise<IStorefrontResult> {
    if (command.operation === "dialog") {
      let sourceTaskId: string | undefined;
      let storeId = options.storeId;
      if (command.fromThread) {
        if (command.turn.kind === "start" || !command.turn.threadId) {
          throw new Error("Validation error. Select a conversation thread");
        }
        const task = await this.subject.customerWork.taskForThread(
          customerId,
          command.turn.threadId,
        );
        const store = await this.subject.modules.ecommerce.store.findById({
          id: task.storeId,
        });
        if (!store || store.variant === "hidden") {
          throw new Error("Not Found error. The storefront is unavailable");
        }
        sourceTaskId = task.id;
        if (storeId && storeId !== store.id) {
          throw new Error(
            "Not Found error. Conversation unavailable in this store",
          );
        }
        storeId = store.id;
      }
      return this.dialog(customerId, command.turn, {
        scope: options.channel,
        quietReopen: true,
        senderAccessToken: options.senderAccessToken,
        storeId,
        storeSlug: options.storeSlug,
        sourceTaskId,
        files: options.files,
      });
    }
    await this.assertBuyer(customerId);
    return this.subject.repository.withSubjectLock(
      { subjectId: customerId },
      async () => {
        const store = await this.store(options);
        if (command.operation === "exit") {
          await this.subject.repository.selectStorefrontConversation(
            customerId,
            store.id,
            options.channel,
          );
          return {};
        }
        let view;
        if (command.operation === "open-consultation") {
          view = await this.open(customerId, store.id, command);
        } else if (command.operation === "order-product") {
          view = await this.order(customerId, store.id, command);
        } else if (command.operation === "order-recommendation") {
          view = await this.orderRecommendation(customerId, store.id, command);
        } else {
          view = await this.resume(customerId, store.id, command.taskId);
        }
        await this.subject.repository.selectStorefrontConversation(
          customerId,
          store.id,
          options.channel,
          view.taskId,
        );
        return { view };
      },
    );
  }

  private async open(
    customerId: string,
    storeId: string,
    command: Extract<TStorefrontCommand, { operation: "open-consultation" }>,
  ) {
    let product;
    if (command.productId) {
      [product] = await this.products(storeId, command.productId);
      if (!product) {
        throw new Error(
          "Not Found error. The product is unavailable in this store",
        );
      }
    }
    return this.subject.customerWork.openStorefrontConsultation(customerId, {
      storeId,
      operationKey: command.operationKey,
      ...(product && {
        productId: product.productId,
        offerId: product.offerId,
      }),
    });
  }

  private async orderRecommendation(
    customerId: string,
    storeId: string,
    command: Extract<TStorefrontCommand, { operation: "order-recommendation" }>,
    expectedSourceTaskId?: string,
  ) {
    const { messageId, productId } = command;
    const { social, crm } = this.subject.modules;
    const [message, placements] = await Promise.all([
      social.message.findById({ id: messageId }),
      social.threadsToMessages.find(criteria({ messageId })),
    ]);
    const unavailable =
      "Not Found error. The recommended product is unavailable in this conversation";
    if (
      !message?.workReplyKey ||
      placements.length !== 1 ||
      !(
        readStorefrontOrderButtons(message)
          ?.flat()
          .some((button) => button.productId === productId) ||
        readStorefrontDialogButtons(message)
          ?.flat()
          .some(
            ({ callback_data }) =>
              callback_data === `sf:order:${productId}` ||
              callback_data === `svc:order:${productId}`,
          )
      )
    ) {
      throw new Error(unavailable);
    }
    const channel = await social.chatsToCrmModuleTasks.forThread(
      placements[0].threadId,
    );
    if (!channel || !isStorefrontConsultation(channel)) {
      throw new Error(unavailable);
    }
    const source = await crm.task.findById({ id: channel.crmModuleTaskId });
    if (
      !source ||
      source.storeId !== storeId ||
      source.customerId !== customerId ||
      source.orderId ||
      (expectedSourceTaskId && expectedSourceTaskId !== source.id)
    ) {
      throw new Error(unavailable);
    }

    const receipt = message.metadata?.storefrontOrderTasks?.[productId];
    if (typeof receipt === "string") {
      return this.resume(customerId, storeId, receipt, productId);
    }
    if (
      source.status === "closed" ||
      (source.deadlineAt && source.deadlineAt <= new Date())
    ) {
      throw new Error("Conflict error. This consultation has ended");
    }
    const view = await this.order(
      customerId,
      storeId,
      {
        operation: "order-product",
        productId,
        operationKey: uuidV5(productId, messageId),
      },
      source.id,
    );
    // A second click on this recommendation opens the same order.
    await social.message.updateWorkReplyActions(
      messageId,
      message.workReplyKey,
      {
        metadata: {
          ...message.metadata,
          storefrontOrderTasks: {
            ...message.metadata?.storefrontOrderTasks,
            [productId]: view.taskId,
          },
        },
      },
    );
    return view;
  }

  private async order(
    customerId: string,
    storeId: string,
    command: Extract<TStorefrontCommand, { operation: "order-product" }>,
    consultationTaskId?: string,
  ) {
    const [product] = await this.products(storeId, command.productId);
    if (!product?.order) {
      throw new Error(
        "Not Found error. The product cannot be ordered in this store",
      );
    }
    return this.subject.customerWork.openStorefrontOrder(customerId, {
      operation: "add",
      storeId,
      productId: product.productId,
      offerId: product.offerId,
      operationKey: command.operationKey,
      selection: { quantity: 1 },
      consultationTaskId,
    });
  }

  private async resume(
    customerId: string,
    storeId: string,
    taskId: string,
    orderedProductId?: string,
  ) {
    const task = await this.subject.modules.crm.task.get({ storeId, taskId });
    if (
      task.customerId !== customerId ||
      (orderedProductId &&
        (!task.orderId || task.productId !== orderedProductId)) ||
      !(await this.subject.customerWork.storefrontConversation(task))
    ) {
      throw new Error(
        "Not Found error. The customer conversation could not be found",
      );
    }
    if (task.orderId) {
      await this.subject.ecommerceModuleOrderAssertAccess({
        subjectId: customerId,
        orderId: task.orderId,
      });
    }
    return this.subject.customerWork.view(customerId, { storeId, taskId });
  }
}
