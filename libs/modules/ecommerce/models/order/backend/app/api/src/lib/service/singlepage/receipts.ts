import { parseExactMonetaryAmount } from "@sps/backend-utils";
import { userStories } from "@sps/shared-configuration";
import type { IOrderWorkPayment } from "@sps/ecommerce/models/order/sdk/model";
import type { Service as Order } from "./index";

const defaultTemplate =
  userStories.subjectCreateOrder.order.update.approving.receipt;
type OrderRecord = NonNullable<Awaited<ReturnType<Order["findById"]>>>;
type ReceiptTemplate = Awaited<
  ReturnType<Order["modules"]["fileStorage"]["file"]["find"]>
>[number];

export class OrderReceipts {
  constructor(private readonly order: Order) {}

  templates() {
    return this.order.modules.fileStorage.file.find({
      params: {
        filters: {
          and: [
            {
              column: "variant",
              method: "ilike",
              value: "generate-template-ecommerce-order-receipt-",
            },
          ],
        },
        orderBy: { and: [{ column: "id", method: "asc" }] },
      },
    });
  }

  async data(entity: OrderRecord, paid?: IOrderWorkPayment) {
    const filters = {
      and: [{ column: "orderId", method: "eq" as const, value: entity.id }],
    };
    const [currencyLinks, lines] = await Promise.all([
      this.order.module.ordersToBillingModuleCurrencies.find({
        params: { filters },
      }),
      this.order.module.ordersToProducts.find({ params: { filters } }),
    ]);
    const selectedLinks = paid
      ? currencyLinks.filter(
          (link) => link.billingModuleCurrencyId === paid.currencyId,
        )
      : currencyLinks;
    if (!selectedLinks.length || !lines.length) {
      throw new Error(
        "Not Found error. The order receipt requires its currency and products",
      );
    }
    const [currencies, products] = await Promise.all([
      this.order.modules.billing.currency.find({
        params: {
          filters: {
            and: [
              {
                column: "id",
                method: "inArray",
                value: selectedLinks.map(
                  (link) => link.billingModuleCurrencyId,
                ),
              },
            ],
          },
        },
      }),
      this.order.module.product.find({
        params: {
          filters: {
            and: [
              {
                column: "id",
                method: "inArray",
                value: lines.map((line) => line.productId),
              },
            ],
          },
        },
      }),
    ]);
    const productsById = new Map(
      products.map((product) => [product.id, product]),
    );
    const currenciesById = new Map(
      currencies.map((currency) => [currency.id, currency]),
    );
    const ordersToProducts = lines.map((line) => {
      const product = productsById.get(line.productId);
      if (!product) {
        throw new Error("Not Found error. Order receipt product not found");
      }
      return { ...line, product };
    });
    const exchange =
      entity.variant === "currency-exchange"
        ? await this.order.walletSettlement.savedPayment(entity.id)
        : undefined;
    const ordersToBillingModuleCurrencies = selectedLinks.map((link) => {
      const billingModuleCurrency = currenciesById.get(
        link.billingModuleCurrencyId,
      );
      if (!billingModuleCurrency) {
        throw new Error("Not Found error. Order receipt currency not found");
      }
      return {
        ...link,
        amount: exchange?.amount ?? link.amount,
        billingModuleCurrency,
      };
    });
    const checkoutAttributesByCurrency = paid
      ? {
          amount: parseExactMonetaryAmount(paid.price),
          type: ordersToProducts[0].product.type,
        }
      : exchange
        ? {
            amount: parseExactMonetaryAmount(exchange.amount),
            type: ordersToProducts[0].product.type,
          }
        : await this.order.findByIdCheckoutAttributesByCurrency({
            id: entity.id,
            billingModuleCurrencyId: selectedLinks[0].billingModuleCurrencyId,
          });
    const {
      fulfillmentWork,
      bankQuote,
      purchaseKey,
      purchaseAttempt,
      paymentReceiptPending,
      fulfillmentNotificationStatus,
      ...order
    } = entity;
    return {
      ...order,
      checkoutAttributesByCurrency,
      ordersToProducts,
      ordersToBillingModuleCurrencies,
    };
  }

  async render(
    order: Awaited<ReturnType<OrderReceipts["data"]>>,
    file?: ReceiptTemplate,
  ) {
    const template = file ?? defaultTemplate;
    const data = {
      variant: template.variant,
      width: template.width ?? undefined,
      height: template.height ?? undefined,
      ecommerce: { order },
      fileStorage: { file },
    };
    const bytes =
      await this.order.modules.fileStorage.file.renderOrderReceipt(data);
    return { bytes, mimeType: "image/png", name: `receipt-${order.id}.png` };
  }

  pending(limit: number, ids?: string[], after?: string) {
    return this.order.repository.pendingPaymentEffects(limit, ids, after);
  }

  queueNotification(id: string, status: string) {
    return this.order.repository.recordPaymentEffects(id, {
      fulfillmentNotificationStatus: status,
    });
  }

  finishNotification(id: string, status: string) {
    return this.order.repository.recordPaymentEffects(
      id,
      { fulfillmentNotificationStatus: null },
      status,
    );
  }

  async recover(entity: OrderRecord) {
    const [effect] = await this.pending(1, [entity.id]);
    if (effect?.receipt) {
      await this.issue(entity);
    }
  }

  private async linked(orderId: string, fileId: string, variant: string) {
    const [link] = await this.order.module.ordersToFileStorageModuleFiles.find({
      params: {
        filters: {
          and: [
            { column: "orderId", method: "eq", value: orderId },
            { column: "fileStorageModuleFileId", method: "eq", value: fileId },
            { column: "variant", method: "eq", value: variant },
          ],
        },
        limit: 1,
      },
    });
    return Boolean(link);
  }

  private link(orderId: string, fileId: string, variant: string) {
    return this.order.module.ordersToFileStorageModuleFiles.create({
      data: { orderId, fileStorageModuleFileId: fileId, variant },
    });
  }

  async issue(entity: OrderRecord) {
    const id = entity.id;
    if (!(await this.order.work.findByOrder(id))) {
      const data = await this.data(entity);
      const templates = await this.templates();
      for (const template of templates) {
        if (await this.linked(id, template.id, "receipt-template")) {
          continue;
        }
        // Render over HTTP before locking. The two links and private file
        // metadata commit together, even when two API processes render.
        const image = await this.render(data, template);
        await this.order.repository.withLifecycleLock(id, async () => {
          if (await this.linked(id, template.id, "receipt-template")) {
            return;
          }
          const receipt =
            await this.order.modules.fileStorage.file.privateContent.write(
              image,
            );
          await this.link(id, template.id, "receipt-template");
          await this.link(id, receipt.id, "receipt-private");
        });
      }
      await this.attachProducts(data);
    }
    await this.order.repository.recordPaymentEffects(id, {
      paymentReceiptPending: false,
    });
  }

  private async attachProducts(
    order: Awaited<ReturnType<OrderReceipts["data"]>>,
  ) {
    const related =
      await this.order.module.product.module.productsToFileStorageModuleFiles.find(
        {
          params: {
            filters: {
              and: [
                {
                  column: "productId",
                  method: "inArray",
                  value: order.ordersToProducts.map((line) => line.productId),
                },
                {
                  column: "variant",
                  method: "eq",
                  value: "attachment-default",
                },
              ],
            },
          },
        },
      );
    if (!related.length) {
      return;
    }
    const files = await this.order.modules.fileStorage.file.find({
      params: {
        filters: {
          and: [
            {
              column: "id",
              method: "inArray",
              value: related.map((link) => link.fileStorageModuleFileId),
            },
          ],
        },
      },
    });
    for (const file of files) {
      const generated = file.variant.includes("generate-template-");
      if (!generated && file.variant !== "default") {
        continue;
      }
      const marker = generated ? "attachment-template" : "attachment-default";
      if (await this.linked(order.id, file.id, marker)) {
        continue;
      }
      let fileId = file.id;
      if (generated) {
        const storage = this.order.modules.fileStorage.file;
        const template = {
          variant: file.variant,
          width: file.width ?? undefined,
          height: file.height ?? undefined,
          ecommerce: { order },
          fileStorage: { file },
        };
        const bytes = await storage.renderOrderReceipt(template);
        const { entity } = await storage.storePublicImage(
          new File([bytes], "attachment.png", { type: "image/png" }),
          { requestId: `ecommerce.order.attachment:${order.id}:${file.id}` },
        );
        fileId = entity.id;
      }
      await this.order.repository.withLifecycleLock(order.id, async () => {
        if (await this.linked(order.id, file.id, marker)) {
          return;
        }
        if (generated) {
          await this.link(order.id, file.id, marker);
        }
        await this.link(order.id, fileId, "attachment-default");
      });
    }
  }

  async forPayment(paid: IOrderWorkPayment) {
    const entity = await this.order.findById({ id: paid.orderId });
    if (!entity) {
      throw new Error("Not Found error. Paid order not found");
    }
    const templates = await this.templates();
    const template =
      templates.find(({ variant }) => variant === defaultTemplate.variant) ??
      templates[0];
    const order = await this.data(entity, paid);
    return this.render(order, template);
  }
}
