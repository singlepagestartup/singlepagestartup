import { route as categoryRoute } from "@sps/ecommerce/models/category/sdk/model";
import { route as categoryProductRoute } from "@sps/ecommerce/relations/categories-to-products/sdk/model";
import { route as productAttributeRoute } from "@sps/ecommerce/relations/products-to-attributes/sdk/model";
import { route as attributeKeyLinkRoute } from "@sps/ecommerce/relations/attribute-keys-to-attributes/sdk/model";
import { route as attributeKeyRoute } from "@sps/ecommerce/models/attribute-key/sdk/model";
import { route as attributeRoute } from "@sps/ecommerce/models/attribute/sdk/model";
import { Service as ProductAccess } from "../../../../startup/ecommerce/product/access";
import { v5 as uuidV5 } from "uuid";
import {
  reservedCatalogKeySlugs,
  sensitiveCatalogKeySlugPattern,
} from "@sps/rbac/models/subject/sdk/model/src/lib/store-catalog-directories";
import { consistencyContext } from "@sps/shared-backend-api";
import {
  canDiscussCompletedOrder,
  readStorefrontDialogButtons,
  readStorefrontOrderCallback,
  readStorefrontOrderButtons,
  attachedProductReferenceSchema,
  type IStorefrontCatalog,
  type IStorefrontConversation,
  type IStorefrontConversations,
  type IStorefrontResult,
  type IStorefrontProduct,
  type ICustomerWorkOfferAvailability,
  type IAttachedProductReference,
  type IAttachedProduct,
  type TStorefrontTitle,
  type TStorefrontDialogTurn,
  storefrontDialogProduct,
  storefrontDialogSchema,
  storefrontDialogOrderSchema,
  type IStorefrontDialogInput,
  type IStorefrontOpenConsultationInput,
  type IStorefrontOrderRecommendationInput,
  type IStorefrontOrderProductInput,
  type IStorefrontDialogOrderInput,
} from "@sps/rbac/models/subject/sdk/model";
import type { Service as SubjectService } from "../../../index";
import {
  Service as StorefrontDialog,
  type IStorefrontDialogContext,
} from "../../../../startup/ecommerce/customer-work/storefront-dialog";
import {
  catalogFixedPriceLabel,
  catalogUsagePriceLabel,
  criteria,
  inIds,
  isStorefrontConsultation,
  publicProductText,
} from "../utils";

import type { IPlacedChatButton } from "../../../social-module/chat/input";
import { telegramCustomerWorkDestination } from "../delivery";
import { Service as TelegramStorefront } from "../../../../startup/telegram/storefront";

export interface IChannelOptions {
  senderAccessToken?: string;
  channel: "web" | "telegram";
  storeId?: string;
  files?: File[];
}

interface IDialogOptions {
  senderAccessToken?: string;
  onReply?: IStorefrontDialogContext["onReply"];
  quietReopen?: boolean;
  scope: string;
  sourceTaskId?: string;
  telegramChatId?: string;
  storeId?: string;
  files?: File[];
  sourceSystemId?: string;
  replyToMessageId?: string;
  onSelect?: (conversation: IStorefrontConversation) => Promise<void>;
  verifyThread?: (conversation: IStorefrontConversation) => Promise<void>;
}

export class Service {
  constructor(private readonly subject: SubjectService) {}

  private async products(
    storeId: string,
    productId?: string,
    includePricing = false,
    offerId?: string,
    subjectId?: string,
  ): Promise<IStorefrontProduct[]> {
    const { ecommerce } = this.subject.modules;
    const candidates = await ecommerce.store.retailProducts(
      storeId,
      productId,
      offerId,
    );
    const readable = await new ProductAccess(this.subject).readableOffers(
      subjectId,
      candidates.map(({ offer }) => offer),
    );
    const visibleIds = new Set(readable.map(({ id }) => id));
    const selections = candidates.filter(({ offer }) =>
      visibleIds.has(offer.id),
    );
    if (!selections.length) return [];
    const productIds = selections.map(({ product }) => product.id);
    const [links, funnel] = await Promise.all([
      ecommerce.categoriesToProducts.find(
        inIds("productId", productIds, { variant: "default" }),
      ),
      this.subject.customerWork.storefrontConsultationFunnel(storeId),
    ]);
    const allowedCategories =
      await this.subject.isAuthorizedService.canReadRecords(
        subjectId,
        links.flatMap(({ id, categoryId }) => [
          `${categoryProductRoute}/${id}`,
          `${categoryRoute}/${categoryId}`,
        ]),
      );
    const categoriesByProduct = new Map<string, Set<string>>();
    for (const { id, productId, categoryId } of links) {
      if (
        !allowedCategories.has(`${categoryProductRoute}/${id}`) ||
        !allowedCategories.has(`${categoryRoute}/${categoryId}`)
      )
        continue;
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
          ? await this.pricingLabel(offer.id, Boolean(work.workMetered), work)
          : undefined;
        return {
          productId: product.id,
          offerId: offer.id,
          configurationKey: offer.configurationKey || undefined,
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
      return catalogUsagePriceLabel(work.workTariff);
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

  async retailSelection(
    reference: IAttachedProductReference,
    subjectId?: string,
  ) {
    const { store } = this.subject.modules.ecommerce;
    const owner = await store.findById({ id: reference.storeId });
    if (!owner || owner.variant === "hidden") return undefined;
    const [selected] = await store.retailProducts(
      owner.id,
      reference.productId,
      reference.offerId,
    );
    if (!selected) return undefined;
    const readable = await new ProductAccess(this.subject).readableOffers(
      subjectId,
      [selected.offer],
    );
    return readable.length ? selected : undefined;
  }

  private async productFeatures(
    productId: string,
    subjectId?: string,
  ): Promise<IAttachedProduct["attributes"]> {
    const { ecommerce } = this.subject.modules;
    const rows = await ecommerce.productsToAttributes.find(
      criteria({ productId, variant: "default" }),
    );
    if (!rows.length) return undefined;
    const ids = rows.map(({ attributeId }) => attributeId);
    const links = await ecommerce.attributeKeysToAttributes.find(
      inIds("attributeId", ids, { variant: "default" }),
    );
    if (!links.length) return undefined;
    const keys = await ecommerce.attributeKey.find(
      inIds(
        "id",
        links.map(({ attributeKeyId }) => attributeKeyId),
        { variant: "default" },
      ),
    );
    const visible = new Map(
      keys
        .filter(
          (key) =>
            ["feature", "interval"].includes(key.type) &&
            (!reservedCatalogKeySlugs.includes(key.slug) ||
              (key.type === "interval" && key.slug === "interval")) &&
            !sensitiveCatalogKeySlugPattern.test(key.slug) &&
            ["string", "number", "boolean", "date", "datetime"].includes(
              key.field,
            ),
        )
        .map((key) => [key.id, key]),
    );
    const withheld = new Set(
      links
        .filter((link) => !visible.has(link.attributeKeyId))
        .map((link) => link.attributeId),
    );
    const readable = links.filter((link) => !withheld.has(link.attributeId));
    if (!readable.length) return undefined;
    const values = await ecommerce.attribute.find(
      inIds(
        "id",
        readable.map((link) => link.attributeId),
        { variant: "default" },
      ),
    );
    const allowed = await this.subject.isAuthorizedService.canReadRecords(
      subjectId,
      [
        ...rows.map(({ id }) => `${productAttributeRoute}/${id}`),
        ...links.map(({ id }) => `${attributeKeyLinkRoute}/${id}`),
        ...keys.map(({ id }) => `${attributeKeyRoute}/${id}`),
        ...values.map(({ id }) => `${attributeRoute}/${id}`),
      ],
    );
    const allowedAttributeIds = new Set(
      rows
        .filter(({ id }) => allowed.has(`${productAttributeRoute}/${id}`))
        .map(({ attributeId }) => attributeId),
    );
    const byId = new Map(
      values
        .filter(({ id }) => allowed.has(`${attributeRoute}/${id}`))
        .map((value) => [value.id, value]),
    );
    const features: NonNullable<IAttachedProduct["attributes"]> = [];
    for (const { id, attributeId, attributeKeyId } of readable) {
      if (
        !allowedAttributeIds.has(attributeId) ||
        !allowed.has(`${attributeKeyLinkRoute}/${id}`) ||
        !allowed.has(`${attributeKeyRoute}/${attributeKeyId}`)
      )
        continue;
      const key = visible.get(attributeKeyId)!;
      const attribute = byId.get(attributeId);
      if (!attribute) continue;
      const title = publicProductText(key.title);
      if (!title) continue;
      let value;
      switch (key.field) {
        case "string":
          value = publicProductText(attribute.string);
          break;
        case "number":
          value = attribute.number;
          break;
        case "boolean":
          value = attribute.boolean;
          break;
        case "date":
          value = attribute.date?.toISOString().slice(0, 10);
          break;
        case "datetime":
          value = attribute.datetime?.toISOString();
          break;
      }
      if (value != null) features.push({ title, value });
    }
    return features.length ? features : undefined;
  }

  async snapshotForAttachment(
    reference: IAttachedProductReference,
    subjectId?: string,
  ): Promise<IAttachedProduct | undefined> {
    const selection = await this.retailSelection(reference, subjectId);
    if (!selection) return undefined;
    const { product, offer } = selection;
    const [work, attributes] = await Promise.all([
      this.subject.customerWork.availability(reference, {
        includeTariff: true,
      }),
      this.productFeatures(product.id, subjectId),
    ]);
    const pricingLabel = await this.pricingLabel(
      offer.id,
      Boolean(work.workMetered),
      work,
    );
    return {
      storeId: reference.storeId,
      productId: product.id,
      offerId: offer.id,
      slug: product.slug,
      sku: offer.sku,
      kind: product.kind,
      type: product.type,
      title: publicProductText(product.title) ?? { en: product.slug },
      configurationKey: offer.configurationKey || undefined,
      ...(attributes && { attributes }),
      ...(product.singleUnitPerOrder && { singleUnitPerOrder: true }),
      shortDescription: publicProductText(product.shortDescription),
      description: publicProductText(product.description),
      pricingLabel: publicProductText(pricingLabel),
      order: work.order,
    };
  }

  async catalogForStore(
    storeId: string,
    subjectId?: string,
  ): Promise<IStorefrontCatalog> {
    await this.subject.modules.ecommerce.store.storefront(storeId);
    const [products, funnel] = await Promise.all([
      this.products(storeId, undefined, true, undefined, subjectId),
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
    if (
      canDiscussCompletedOrder(task) &&
      !(await this.subject.customerWork.pendingOrderCheckout(task))
    ) {
      const threadId =
        await this.subject.customerWork.orderSupport.ensure(task);
      if (threadId) {
        return { ...conversation, threadId, threadVariant: "support" as const };
      }
    }
    return conversation;
  }

  async validateChatButton(
    subjectId: string,
    input: IPlacedChatButton,
    expectedAccount?: string,
  ) {
    if (!input.messageId)
      throw new Error(
        "Conflict error. A storefront button requires its message",
      );
    const message = await this.subject.modules.social.message.findById({
      id: input.messageId,
    });
    const rows =
      message &&
      (readStorefrontOrderButtons(message) ??
        readStorefrontDialogButtons(message));
    const chosen = rows
      ?.flat()
      .find((button) => button.callback_data === input.value);
    if (!chosen) {
      throw new Error("Conflict error. This storefront button is unavailable");
    }
    if (input.channel === "telegram") {
      const delivery =
        await this.subject.modules.notification.notification.findById({
          id: input.messageId,
        });
      const destination = await telegramCustomerWorkDestination(this.subject, {
        ...input,
        customerId: subjectId,
      });
      if (
        !destination ||
        delivery?.status !== "sent" ||
        delivery.reciever !== destination.account ||
        (expectedAccount && destination.account !== expectedAccount)
      )
        throw new Error("Not Found error. This Telegram button is unavailable");
    }
    return chosen.text;
  }

  async handleChatButton(
    customerId: string,
    input: IPlacedChatButton,
  ): Promise<IStorefrontResult> {
    if (!input.messageId)
      throw new Error(
        "Conflict error. A storefront button requires its message",
      );
    const messageId = input.messageId;
    await this.validateChatButton(customerId, input);
    if (input.kind === "order-recommendation") {
      const productId = readStorefrontOrderCallback(input.value);
      if (!productId)
        throw new Error("Conflict error. This recommendation is unavailable");
      return this.subject.repository.withSubjectLock(
        { subjectId: customerId },
        async () => {
          const view = await this.orderFromMessage(
            customerId,
            input.storeId,
            { productId, messageId },
            input.taskId,
          );
          await this.subject.repository.selectStorefrontConversation(
            customerId,
            input.storeId,
            input.channel,
            view.taskId,
          );
          return { view };
        },
      );
    }
    const turn = {
      kind: "button" as const,
      operationKey: input.operationKey,
      messageId: input.messageId,
      value: input.value,
      language: input.language ?? "ru",
      ...(input.fromThread && { threadId: input.threadId }),
    };
    let options: IDialogOptions = {
      scope: input.channel,
      storeId: input.storeId,
      ...(input.fromThread && { sourceTaskId: input.taskId }),
    };
    if (input.channel === "telegram") {
      const destination = await telegramCustomerWorkDestination(this.subject, {
        ...input,
        customerId,
      });
      if (!destination)
        throw new Error(
          "Not Found error. This Telegram conversation is unavailable",
        );
      options = {
        ...options,
        ...new TelegramStorefront(this.subject, destination.account).options(
          customerId,
          "button",
        ),
      };
    }
    return this.runDialog(customerId, turn, options);
  }

  async dialog(
    customerId: string,
    turn: TStorefrontDialogTurn,
    options: IDialogOptions,
  ): Promise<IStorefrontResult> {
    if (turn.kind !== "button")
      return this.runDialog(customerId, turn, options);
    const store = await this.subject.modules.ecommerce.store.storefront(
      options.storeId,
    );
    return this.subject.chatInput.record(
      customerId,
      {
        kind: "storefront-dialog",
        messageId: turn.messageId,
        value: turn.value,
        operationKey: turn.operationKey,
        channel: options.scope === "telegram" ? "telegram" : "web",
        language: turn.language,
        ...(options.sourceTaskId && { fromThread: true }),
      },
      {
        threadId: turn.threadId,
        storeId: store.id,
        taskId: options.sourceTaskId,
        telegramChatId: options.telegramChatId,
      },
    );
  }

  private async runDialog(
    customerId: string,
    turn: TStorefrontDialogTurn,
    options: IDialogOptions,
  ) {
    await this.assertBuyer(customerId);
    const afterCommit: Array<() => Promise<void>> = [];
    const result = await this.subject.repository.withSubjectLock(
      { subjectId: customerId },
      async () => {
        const { id: storeId } =
          await this.subject.modules.ecommerce.store.storefront(
            options.storeId,
          );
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
          telegram: options.scope === "telegram",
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
              operationKey: turn.operationKey,
            });
            return target(view.taskId);
          },
          order: async (
            productId: string,
            sourceTaskId: string,
            messageId: string,
          ) => {
            const view = await this.orderFromMessage(
              customerId,
              storeId,
              { productId, messageId },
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
    const store = await this.subject.modules.ecommerce.store.storefront(
      options.storeId,
    );
    return this.selectedForStore(customerId, store.id, options.channel);
  }

  async conversations(
    customerId: string,
    options: IChannelOptions,
  ): Promise<IStorefrontConversations> {
    await this.assertBuyer(customerId);
    const store = await this.subject.modules.ecommerce.store.storefront(
      options.storeId,
    );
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

  async sendDialog(
    customerId: string,
    props: IStorefrontDialogInput,
    options: IChannelOptions,
  ) {
    const input = storefrontDialogSchema.parse(props);
    return this.sendTurn(customerId, input, options);
  }

  async orderViaDialog(
    customerId: string,
    input: IStorefrontDialogOrderInput,
    options: IChannelOptions,
  ) {
    const { messageId, productId, ...props } = input;
    const { fromThread, ...button } = storefrontDialogOrderSchema.parse(props);
    if (storefrontDialogProduct(button.value) !== productId) {
      throw new Error(
        "Conflict error. The recommendation does not match the selected product",
      );
    }
    return this.sendTurn(
      customerId,
      { turn: { ...button, kind: "button", messageId }, fromThread },
      options,
    );
  }

  async ensureStorefrontAccess(customerId: string, storeId?: string) {
    await this.assertBuyer(customerId);
    if (!storeId) return;
    const store = await this.subject.modules.ecommerce.store.findById({
      id: storeId,
    });
    if (!store || store.variant === "hidden")
      throw new Error("Not Found error. This storefront is unavailable");
  }

  async ensureProductAccess(
    customerId: string,
    storeId: string | undefined,
    productId: string,
  ) {
    const store =
      await this.subject.modules.ecommerce.store.storefront(storeId);
    const [item] = await this.products(
      store.id,
      productId,
      false,
      undefined,
      customerId,
    );
    if (!item?.order || item.productId !== productId)
      throw new Error(
        "Not Found error. This product is unavailable in this storefront",
      );
  }

  async ensureRecommendationAccess(
    customerId: string,
    storeId: string | undefined,
    messageId: string,
    productId: string,
  ) {
    const { social } = this.subject.modules;
    const [message, links] = await Promise.all([
      social.message.findById({ id: messageId }),
      social.threadsToMessages.find(criteria({ messageId })),
    ]);
    const buttons =
      message &&
      (readStorefrontOrderButtons(message) ??
        readStorefrontDialogButtons(message));
    if (
      links.length !== 1 ||
      links[0].variant === "hidden" ||
      !buttons
        ?.flat()
        .some(
          (button) =>
            storefrontDialogProduct(button.callback_data) === productId,
        )
    ) {
      throw new Error("Not Found error. The recommendation is unavailable");
    }
    const task = await this.subject.customerWork.taskForThread(
      customerId,
      links[0].threadId,
    );
    if (
      task.customerId !== customerId ||
      (storeId && task.storeId !== storeId)
    ) {
      throw new Error("Not Found error. The recommendation is unavailable");
    }
  }

  async ensureTaskAccess(
    customerId: string,
    storeId: string | undefined,
    taskId: string,
  ) {
    const store =
      await this.subject.modules.ecommerce.store.storefront(storeId);
    await this.subject.customerWork.taskForCustomer(customerId, {
      storeId: store.id,
      taskId,
    });
  }

  protected async sendTurn(
    customerId: string,
    input: IStorefrontDialogInput,
    options: IChannelOptions,
  ) {
    if (options.files?.length && input.turn.kind !== "text") {
      throw new Error("Validation error. Only messages accept attachments");
    }
    let sourceTaskId: string | undefined;
    let storeId = options.storeId;
    if (input.fromThread) {
      if (input.turn.kind === "start" || !input.turn.threadId) {
        throw new Error("Validation error. Select a conversation thread");
      }
      const task = await this.subject.customerWork.taskForThread(
        customerId,
        input.turn.threadId,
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
    return this.dialog(customerId, input.turn, {
      scope: options.channel,
      quietReopen: true,
      senderAccessToken: options.senderAccessToken,
      storeId,
      sourceTaskId,
      files: options.files,
    });
  }

  async orderRecommendation(
    customerId: string,
    input: IStorefrontOrderRecommendationInput,
    options: IChannelOptions,
  ): Promise<IStorefrontResult> {
    const store = await this.subject.modules.ecommerce.store.storefront(
      options.storeId,
    );
    return this.subject.chatInput.record(
      customerId,
      {
        kind: "order-recommendation",
        channel: options.channel,
        messageId: input.messageId,
        value: `svc:order:${input.productId}`,
        operationKey: uuidV5(input.productId, input.messageId),
      },
      { storeId: store.id },
    );
  }

  async openConsultation(
    customerId: string,
    input: IStorefrontOpenConsultationInput,
    options: IChannelOptions,
  ) {
    return this.selectConversation(customerId, options, (storeId) =>
      this.open(customerId, storeId, input),
    );
  }

  async orderProduct(
    customerId: string,
    input: IStorefrontOrderProductInput,
    options: IChannelOptions,
  ) {
    return this.selectConversation(customerId, options, (storeId) =>
      this.order(customerId, storeId, input),
    );
  }

  async resumeConversation(
    customerId: string,
    taskId: string,
    options: IChannelOptions,
  ) {
    return this.selectConversation(customerId, options, (storeId) =>
      this.resume(customerId, storeId, taskId),
    );
  }

  async exit(
    customerId: string,
    options: IChannelOptions,
  ): Promise<IStorefrontResult> {
    await this.assertBuyer(customerId);
    return this.subject.repository.withSubjectLock(
      { subjectId: customerId },
      async () => {
        const store = await this.subject.modules.ecommerce.store.storefront(
          options.storeId,
        );
        await this.subject.repository.selectStorefrontConversation(
          customerId,
          store.id,
          options.channel,
        );
        return {};
      },
    );
  }

  protected async selectConversation(
    customerId: string,
    options: IChannelOptions,
    load: (storeId: string) => Promise<NonNullable<IStorefrontResult["view"]>>,
  ): Promise<IStorefrontResult> {
    await this.assertBuyer(customerId);
    return this.subject.repository.withSubjectLock(
      { subjectId: customerId },
      async () => {
        const store = await this.subject.modules.ecommerce.store.storefront(
          options.storeId,
        );
        const view = await load(store.id);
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
    command: IStorefrontOpenConsultationInput,
  ) {
    let product;
    if (command.productId) {
      [product] = await this.products(
        storeId,
        command.productId,
        false,
        undefined,
        customerId,
      );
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

  private async orderFromMessage(
    customerId: string,
    storeId: string,
    command: IStorefrontOrderRecommendationInput,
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
    const channel = await social.threadsToCrmModuleTasks.forThread(
      placements[0].threadId,
    );
    if (!channel) {
      throw new Error(unavailable);
    }
    const source = await crm.task.findById({ id: channel.crmModuleTaskId });
    if (
      !source ||
      !isStorefrontConsultation(source) ||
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
    const offered =
      message.metadata?.storefrontOrderOffer ??
      message.metadata?.productCardReference;
    const selection =
      offered === undefined
        ? undefined
        : attachedProductReferenceSchema.parse(offered);
    if (
      selection &&
      (selection.productId !== productId || selection.storeId !== storeId)
    ) {
      throw new Error(unavailable);
    }
    const view = await this.order(
      customerId,
      storeId,
      {
        productId,
        operationKey: uuidV5(productId, messageId),
      },
      source.id,
      selection?.offerId,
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
    command: IStorefrontOrderProductInput,
    consultationTaskId?: string,
    offerId?: string,
  ) {
    const [product] = await this.products(
      storeId,
      command.productId,
      false,
      offerId,
      customerId,
    );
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
      task.storeId !== storeId ||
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
