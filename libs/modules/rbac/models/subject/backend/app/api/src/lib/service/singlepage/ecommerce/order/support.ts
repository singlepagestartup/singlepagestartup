import { createHash } from "node:crypto";
import type { IModel as IProduct } from "@sps/ecommerce/models/product/sdk/model";
import { STORE_TEST_ORDER_VARIANT } from "@sps/ecommerce/models/order/sdk/model";
import { PLACED_ORDER_SUPPORT_CHAT_VARIANT } from "@sps/social/models/chat/sdk/model";
import { PLACED_ORDER_SUPPORT_MESSAGE_VARIANT } from "@sps/social/models/message/sdk/model";
import type { Service as Subject } from "../../index";
import { Service as Grants } from "../../../startup/social-module/chat/grants";
import { criteria, inIds } from "../customer-work/utils";
import { Service as ChatAttachments } from "../../../startup/social-module/chat/attachments";

interface IOrderScope {
  subjectId: string;
  orderId: string;
}

interface IChatScope {
  subjectId: string;
  chatId: string;
  profileId?: string;
  threadId?: string;
}

interface IMessageInput extends IChatScope {
  profileId: string;
  threadId: string;
  text: unknown;
  sourceSystemId: string;
  files: File[];
  hasUnsupportedOptions: boolean;
}

const unavailable = () =>
  new Error("Not Found error. Order support is unavailable");
const nonHuman = ["agent", "anonymous", "artificial-intelligence", "hidden"];

export class Service {
  constructor(protected readonly subject: Subject) {}

  private get links() {
    return this.subject.modules.social.chatsToEcommerceModuleOrders;
  }

  protected supportsProduct({ kind, type }: Pick<IProduct, "kind" | "type">) {
    return kind === "digital" || type === "subscription";
  }

  protected async parties(orderId: string) {
    const [buyerLinks, storeLinks] = await Promise.all([
      this.subject.module.subjectsToEcommerceModuleOrders.find(
        criteria({ ecommerceModuleOrderId: orderId }),
      ),
      this.subject.modules.ecommerce.storesToOrders.find(criteria({ orderId })),
    ]);
    const buyers = [
      ...new Set(
        buyerLinks
          .filter(({ variant }) => variant !== "hidden")
          .map(({ subjectId }) => subjectId),
      ),
    ];
    const stores = [
      ...new Set(
        storeLinks
          .filter(({ variant }) => variant !== "hidden")
          .map(({ storeId }) => storeId),
      ),
    ];
    if (buyers.length !== 1 || stores.length !== 1) {
      return;
    }
    const grants =
      await this.subject.module.subjectsToEcommerceModuleStores.find(
        criteria({ ecommerceModuleStoreId: stores[0], variant: "owner" }),
      );
    const sellers = [...new Set(grants.map(({ subjectId }) => subjectId))];
    return {
      buyerId: buyers[0],
      sellerId: sellers.length === 1 ? sellers[0] : undefined,
    };
  }

  private async humanProfiles(subjectId: string, ids?: string[]) {
    const person = await this.subject.findById({ id: subjectId });
    if (!person || nonHuman.includes(person.variant)) {
      return [];
    }
    const links = this.subject.module.subjectsToSocialModuleProfiles;
    const people = await links.find(criteria({ subjectId }));
    const personal = new Set(
      people
        .filter(
          ({ variant }) => variant === "default" || variant === "telegram",
        )
        .map(({ socialModuleProfileId }) => socialModuleProfileId)
        .filter((id) => !ids || ids.includes(id)),
    );
    if (!personal.size) {
      return [];
    }
    const profileQuery = inIds("id", [...personal]);
    const ownersQuery = inIds("socialModuleProfileId", [...personal]);
    const [profiles, owners] = await Promise.all([
      this.subject.modules.social.profile.find(profileQuery),
      links.find(ownersQuery),
    ]);
    const defaultIds = new Set(
      people
        .filter(({ variant }) => variant === "default")
        .map(({ socialModuleProfileId }) => socialModuleProfileId),
    );
    return profiles
      .filter(
        ({ id, variant }) =>
          !nonHuman.includes(variant) &&
          !owners.some(
            (owner) =>
              owner.variant !== "hidden" &&
              owner.socialModuleProfileId === id &&
              owner.subjectId !== subjectId,
          ),
      )
      .sort(
        (left, right) =>
          Number(defaultIds.has(right.id)) - Number(defaultIds.has(left.id)) ||
          left.id.localeCompare(right.id),
      );
  }

  private async eligible(input: IOrderScope) {
    const parties = await this.parties(input.orderId);
    if (
      !parties ||
      parties.buyerId !== input.subjectId ||
      !parties.sellerId ||
      parties.sellerId === parties.buyerId
    ) {
      return;
    }
    const { ecommerce } = this.subject.modules;
    const order = await ecommerce.order.findById({ id: input.orderId });
    if (
      !order ||
      order.type !== "history" ||
      ["hidden", STORE_TEST_ORDER_VARIANT].includes(order.variant)
    ) {
      return;
    }
    const lines = await ecommerce.ordersToProducts.find(
      criteria({ orderId: order.id }),
    );
    const productIds = lines
      .filter(({ parentLineId }) => !parentLineId)
      .map(({ productId }) => productId);
    if (!productIds.length) {
      return;
    }
    const products = await ecommerce.product.find(inIds("id", productIds));
    if (!products.some((product) => this.supportsProduct(product))) {
      return;
    }
    if (!order.subscriptionPeriodInvoiceId) {
      const settled = await this.subject.ecommerceModuleOrderSettledIds({
        orderIds: [order.id],
      });
      if (!settled.has(order.id)) {
        return;
      }
    }
    const [[buyer], [seller]] = await Promise.all([
      this.humanProfiles(parties.buyerId),
      this.humanProfiles(parties.sellerId),
    ]);
    if (!buyer || !seller || buyer.id === seller.id) {
      return;
    }
    return { buyerProfileId: buyer.id, sellerProfileId: seller.id };
  }

  private async thread(chatId: string) {
    const { social } = this.subject.modules;
    const [chat, threads] = await Promise.all([
      social.chat.findById({ id: chatId }),
      social.chatsToThreads.find(criteria({ chatId })),
    ]);
    if (
      chat?.variant !== PLACED_ORDER_SUPPORT_CHAT_VARIANT ||
      threads.length !== 1 ||
      threads[0].variant !== "default"
    ) {
      return;
    }
    const { threadId } = threads[0];
    const placements = await social.chatsToThreads.find(criteria({ threadId }));
    if (placements.length !== 1 || placements[0].chatId !== chatId) {
      return;
    }
    return { chatId, threadId };
  }

  async canRead(input: IChatScope) {
    return Boolean(await this.profileIdFor(input));
  }

  async profileIdFor(input: IChatScope) {
    const profileId = await this.eligibleProfileId(input);
    if (
      profileId &&
      (await new Grants(this.subject).canReadScoped(
        input.subjectId,
        input.chatId,
      ))
    ) {
      return profileId;
    }
    return undefined;
  }

  private async eligibleProfileId(input: IChatScope) {
    const links = await this.links.find(
      criteria({ chatId: input.chatId, variant: "support" }),
    );
    if (links.length !== 1) {
      return;
    }
    const parties = await this.parties(links[0].ecommerceModuleOrderId);
    if (
      !parties ||
      (input.subjectId !== parties.buyerId &&
        input.subjectId !== parties.sellerId)
    ) {
      return;
    }
    const thread = await this.thread(input.chatId);
    if (!thread || (input.threadId && input.threadId !== thread.threadId)) {
      return;
    }
    const members = await this.subject.modules.social.profilesToChats.find(
      criteria({ chatId: input.chatId, variant: "default" }),
    );
    const profileIds = members
      .map(({ profileId }) => profileId)
      .filter((profileId) => !input.profileId || profileId === input.profileId);
    const [profile] = await this.humanProfiles(input.subjectId, profileIds);
    return profile?.id;
  }

  async scopeRecipients(chatId: string) {
    const links = await this.links.find(
      criteria({ chatId, variant: "support" }),
    );
    if (links.length !== 1) {
      return [];
    }
    const parties = await this.parties(links[0].ecommerceModuleOrderId);
    if (!parties?.sellerId || parties.sellerId === parties.buyerId) {
      return [];
    }
    const recipients = [parties.buyerId, parties.sellerId];
    for (const subjectId of recipients) {
      if (!(await this.eligibleProfileId({ subjectId, chatId }))) {
        return [];
      }
    }
    return recipients;
  }

  async grantFile(chatId: string, fileId: string) {
    const links = await this.links.find(
      criteria({ chatId, variant: "support" }),
    );
    if (links.length !== 1) {
      return;
    }
    const parties = await this.parties(links[0].ecommerceModuleOrderId);
    if (!parties) {
      return;
    }
    for (const subjectId of [parties.buyerId, parties.sellerId]) {
      if (subjectId && (await this.canRead({ subjectId, chatId }))) {
        await new Grants(this.subject).grantScopedFile(
          subjectId,
          chatId,
          fileId,
        );
      }
    }
  }

  async assertCanSend(input: IChatScope) {
    const links = await this.links.find(
      criteria({ chatId: input.chatId, variant: "support" }),
    );
    const parties =
      links.length === 1
        ? await this.parties(links[0].ecommerceModuleOrderId)
        : undefined;
    if (
      !parties?.sellerId ||
      parties.sellerId === parties.buyerId ||
      !(await this.canRead(input))
    ) {
      throw unavailable();
    }
    const otherSubjectId =
      input.subjectId === parties.buyerId ? parties.sellerId : parties.buyerId;
    if (
      !(await this.canRead({
        subjectId: otherSubjectId,
        chatId: input.chatId,
        threadId: input.threadId,
      }))
    ) {
      throw unavailable();
    }
  }

  async send(input: IMessageInput) {
    const description = typeof input.text === "string" ? input.text.trim() : "";
    if (
      (!description && !input.files.length) ||
      description.length > 8000 ||
      input.hasUnsupportedOptions
    ) {
      throw new Error(
        "Validation error. Send a file or a message of up to 8000 characters",
      );
    }
    const key =
      input.sourceSystemId &&
      createHash("sha256")
        .update(
          JSON.stringify([input.chatId, input.profileId, input.sourceSystemId]),
        )
        .digest("hex");
    const sourceSystemId = key ? `placed-order-support:${key}` : undefined;
    return new ChatAttachments(this.subject).create({
      ...input,
      data: {
        description,
        sourceSystemId,
        variant: PLACED_ORDER_SUPPORT_MESSAGE_VARIANT,
      },
      ...(sourceSystemId && {
        findExisting: () =>
          this.existingMessage(input, sourceSystemId, description),
      }),
    });
  }

  private async existingMessage(
    input: IMessageInput,
    sourceSystemId: string,
    description: string,
  ) {
    const { social } = this.subject.modules;
    const [message] = await social.message.find(
      criteria({
        sourceSystemId,
        variant: PLACED_ORDER_SUPPORT_MESSAGE_VARIANT,
      }),
    );
    if (!message) {
      return;
    }
    const [chats, threads, authors] = await Promise.all([
      social.chatsToMessages.find(criteria({ messageId: message.id })),
      social.threadsToMessages.find(criteria({ messageId: message.id })),
      social.profilesToMessages.find(
        criteria({ messageId: message.id, variant: "default" }),
      ),
    ]);
    if (
      chats.length !== 1 ||
      chats[0].chatId !== input.chatId ||
      threads.length !== 1 ||
      threads[0].threadId !== input.threadId ||
      authors.length !== 1 ||
      authors[0].profileId !== input.profileId ||
      message.description !== description
    ) {
      throw new Error(
        "Conflict error. This request key belongs to another message",
      );
    }
    return message;
  }

  async existing(input: IOrderScope) {
    const links = await this.links.find(
      criteria({ ecommerceModuleOrderId: input.orderId, variant: "support" }),
    );
    if (
      links.length !== 1 ||
      !(await this.canRead({
        subjectId: input.subjectId,
        chatId: links[0].chatId,
      }))
    ) {
      return;
    }
    return this.thread(links[0].chatId);
  }

  async canOpen(input: IOrderScope) {
    return Boolean(await this.eligible(input));
  }

  async open(
    input: IOrderScope,
  ): Promise<{ chatId: string; threadId: string }> {
    const { subjectId, orderId } = input;
    await this.subject.ecommerceModuleOrderAssertAccess(input);
    return this.subject.repository.withOrderDelivery(input, async () => {
      const { ecommerce, social } = this.subject.modules;
      await ecommerce.order.lockForLifecycle({ id: orderId });
      const participants = await this.eligible(input);
      if (!participants) {
        throw unavailable();
      }
      const { buyerProfileId, sellerProfileId } = participants;
      const existing = await this.links.find(
        criteria({ ecommerceModuleOrderId: orderId, variant: "support" }),
      );
      if (existing.length) {
        if (
          existing.length === 1 &&
          (await this.canRead({ subjectId, chatId: existing[0].chatId }))
        ) {
          const thread = await this.thread(existing[0].chatId);
          if (thread) {
            return thread;
          }
        }
        throw unavailable();
      }

      const chat = await social.chat.create({
        data: {
          variant: PLACED_ORDER_SUPPORT_CHAT_VARIANT,
          title: `Поддержка по заказу ${orderId.slice(-8)}`,
        },
      });
      const thread =
        await this.subject.socialModuleChatLifecycleEnsureDefaultThreadForChat({
          socialModuleChatId: chat.id,
        });
      for (const profileId of [buyerProfileId, sellerProfileId]) {
        await social.profilesToChats.create({
          data: { chatId: chat.id, profileId, variant: "default" },
        });
      }
      await this.links.create({
        data: {
          chatId: chat.id,
          ecommerceModuleOrderId: orderId,
          variant: "support",
        },
      });
      const parties = await this.parties(orderId);
      if (!parties?.sellerId) {
        throw unavailable();
      }
      const grants = new Grants(this.subject);
      await grants.grantScoped(parties.buyerId, chat.id);
      await grants.grantScoped(parties.sellerId, chat.id);
      await grants.markManaged(chat.id);
      return { chatId: chat.id, threadId: thread.id };
    });
  }
}
